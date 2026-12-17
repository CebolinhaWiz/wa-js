/*!
 * Copyright 2026 WPPConnect Team
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { expect, test } from '@playwright/test';
import { readFileSync } from 'fs';
import * as path from 'path';
import { ModuleKind, transpileModule } from 'typescript';
import { createContext, runInContext } from 'vm';

import { WPPError } from '../src/util/errors';

function wid(id: string) {
  return {
    _serialized: id,
    isLid: () => id.endsWith('@lid'),
    isPSA: () => false,
    toJid: () => id,
    toString: () => id,
  };
}

interface ApiState {
  online?: boolean;
  senderEnabled?: boolean;
  restricted?: boolean;
  sentState?: number | null;
  unavailable?: boolean;
}

function sendHistoryApi(state: ApiState = {}) {
  const calls: any[] = [];
  const ensured: string[] = [];
  const participant = {
    id: wid('777@lid'),
    groupHistorySentState: state.sentState ?? null,
  };
  const chat = {
    id: wid('123@g.us'),
    isGroup: () => true,
    participants: [participant],
  };

  const exports: any = {};
  const context = createContext({
    exports,
    require(id: string) {
      if (id === '../../assert') {
        return {
          assertWid: (id: any) => (typeof id === 'string' ? wid(id) : id),
        };
      }
      if (id === '../../conn') {
        return { isOnline: () => state.online ?? true };
      }
      if (id === '../../util') {
        return { WPPError };
      }
      if (id === '../../whatsapp/enums') {
        return {
          GroupHistoryNewMemberSurface: {
            MembershipApprovalRequests: 'MembershipApprovalRequests',
            MentionPicker: 'MentionPicker',
            ContactCard: 'ContactCard',
          },
        };
      }
      if (id === '../../whatsapp/functions') {
        return {
          isGroupHistorySenderEnabled: () => state.senderEnabled ?? true,
          isPostJoinHistoryRestrictedWid: () => state.restricted ?? false,
          isAlreadyReceivedState: (value: number | null | undefined) =>
            value === 2 || value === 3,
          sendGroupHistoryToNewMember: state.unavailable
            ? undefined
            : async (args: any) => {
                calls.push(args);
              },
        };
      }
      if (id === '.') {
        return {
          ensureGroup: async (groupId: any) => {
            ensured.push(String(groupId));
            return chat;
          },
        };
      }
      if (id === './ensureGroupAndParticipants') {
        return {
          findGroupParticipant(groupChat: any, target: any) {
            return groupChat.participants.find(
              (p: any) => p.id.toJid() === target.toJid()
            );
          },
        };
      }
      throw new Error(`Unexpected dependency: ${id}`);
    },
  });

  runInContext(
    transpileModule(
      readFileSync(
        path.join(__dirname, '../src/group/functions/sendHistory.ts'),
        'utf8'
      ),
      { compilerOptions: { module: ModuleKind.CommonJS } }
    ).outputText,
    context
  );

  const api = (groupId: any, participantId: any, options?: any) =>
    Promise.resolve(exports.sendHistory(groupId, participantId, options));

  return Object.assign(api, { calls, ensured });
}

test('sendHistory follows the native path with WhatsApp defaults only', async () => {
  const api = sendHistoryApi();
  const result = await api('123@g.us', '777@lid', {
    count: 50,
    since: 123,
  } as any);

  expect(result).toBe(true);
  expect(api.ensured).toEqual(['123@g.us']);
  expect(api.calls).toHaveLength(1);
  const [args] = api.calls;
  expect(args.chat.isGroup()).toBe(true);
  expect(args.newMemberWid.toJid()).toBe('777@lid');
  expect(args.send).toEqual({});
  expect(Object.keys(args.send)).toHaveLength(0);
  expect(args.surface).toBe('ContactCard');
});

test('sendHistory only forwards the telemetry surface option', async () => {
  const api = sendHistoryApi();
  await api('123@g.us', '777@lid', { surface: 'MentionPicker' });

  expect(api.calls).toHaveLength(1);
  expect(api.calls[0].send).toEqual({});
  expect(api.calls[0].surface).toBe('MentionPicker');
});

test('sendHistory blocks when the sender feature is disabled', async () => {
  const api = sendHistoryApi({ senderEnabled: false });
  await expect(api('123@g.us', '777@lid')).rejects.toMatchObject({
    code: 'group_history_sender_disabled',
  });
  expect(api.calls).toHaveLength(0);
});

test('sendHistory blocks restricted participants', async () => {
  const api = sendHistoryApi({ restricted: true });
  await expect(api('123@g.us', '777@lid')).rejects.toMatchObject({
    code: 'group_history_restricted_participant',
  });
  expect(api.calls).toHaveLength(0);
});

test('sendHistory blocks already sent history unless force is set', async () => {
  for (const sentState of [2, 3]) {
    const blocked = sendHistoryApi({ sentState });
    await expect(blocked('123@g.us', '777@lid')).rejects.toMatchObject({
      code: 'group_history_already_sent',
    });
    expect(blocked.calls).toHaveLength(0);

    const forced = sendHistoryApi({ sentState });
    expect(await forced('123@g.us', '777@lid', { force: true })).toBe(true);
    expect(forced.calls).toHaveLength(1);
  }
});

test('sendHistory accepts sent state 0 without force', async () => {
  const api = sendHistoryApi({ sentState: 0 });
  await api('123@g.us', '777@lid');
  expect(api.calls).toHaveLength(1);
});

test('sendHistory accepts HISTORY_NOT_SENT state 1 without force', async () => {
  const api = sendHistoryApi({ sentState: 1 });
  expect(await api('123@g.us', '777@lid')).toBe(true);
  expect(api.calls).toHaveLength(1);
});

test('sendHistory rejects when offline', async () => {
  const api = sendHistoryApi({ online: false });
  await expect(api('123@g.us', '777@lid')).rejects.toMatchObject({
    code: 'not_online',
  });
  expect(api.calls).toHaveLength(0);
});

test('sendHistory rejects participants outside the group', async () => {
  const api = sendHistoryApi();
  await expect(api('123@g.us', '888@lid')).rejects.toMatchObject({
    code: 'group_participant_not_found',
  });
  expect(api.calls).toHaveLength(0);
});

test('sendHistory reports when the native module is unavailable', async () => {
  const api = sendHistoryApi({ unavailable: true });
  await expect(api('123@g.us', '777@lid')).rejects.toMatchObject({
    code: 'group_history_not_available',
  });
});
