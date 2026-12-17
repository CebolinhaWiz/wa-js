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

import { assertWid } from '../../assert';
import { isOnline } from '../../conn';
import { WPPError } from '../../util';
import { ParticipantModel, Wid } from '../../whatsapp';
import { GroupHistoryNewMemberSurface } from '../../whatsapp/enums';
import {
  isAlreadyReceivedState,
  isGroupHistorySenderEnabled,
  isPostJoinHistoryRestrictedWid,
  sendGroupHistoryToNewMember,
} from '../../whatsapp/functions';
import { ensureGroup } from '.';
import { findGroupParticipant } from './ensureGroupAndParticipants';

export interface SendHistoryOptions {
  /**
   * Send even when the participant already has a group history state.
   * Only use it when you know the participant did not receive the history.
   */
  force?: boolean;
  /** Telemetry surface label only; it does not change the history contents */
  surface?:
    GroupHistoryNewMemberSurface | keyof typeof GroupHistoryNewMemberSurface;
}

/**
 * Send the group message history to a participant.
 *
 * It follows the same path WhatsApp uses when a member is added to a group:
 * the message count and time window are calculated by WhatsApp itself.
 * The history is sent to `participantId` and the usual "sent history" notice
 * is posted in the group. Sending is irreversible.
 *
 * @returns `true` when the history was handed over to WhatsApp's native flow
 *
 * @example
 * ```javascript
 * const sent = await WPP.group.sendHistory('[group-id]@g.us', '[number]@c.us');
 * ```
 *
 * @category Group
 */
export async function sendHistory(
  groupId: string | Wid,
  participantId: string | Wid,
  options: SendHistoryOptions = {}
): Promise<boolean> {
  const groupChat = await ensureGroup(groupId);

  const wid = assertWid(participantId);
  const participant = findGroupParticipant(groupChat, wid);

  if (!participant) {
    throw new WPPError(
      'group_participant_not_found',
      `Group ${groupChat.id._serialized}: Participant '${wid._serialized}' not found`
    );
  }

  if (!isOnline()) {
    throw new WPPError('not_online', 'You are not connected to WhatsApp');
  }

  if (
    typeof isGroupHistorySenderEnabled !== 'function' ||
    typeof isAlreadyReceivedState !== 'function' ||
    typeof sendGroupHistoryToNewMember !== 'function'
  ) {
    throw new WPPError(
      'group_history_not_available',
      "WhatsApp's group history functions are not available in this session"
    );
  }

  if (!isGroupHistorySenderEnabled(groupChat.id)) {
    throw new WPPError(
      'group_history_sender_disabled',
      `Sending group history is disabled for ${groupChat.id._serialized}`
    );
  }

  if (isPostJoinHistoryRestrictedWid?.(participant.id)) {
    throw new WPPError(
      'group_history_restricted_participant',
      `Participant '${participant.id._serialized}' is not allowed to receive group history`
    );
  }

  const sentState = (
    participant as ParticipantModel & { groupHistorySentState?: number | null }
  ).groupHistorySentState;

  if (isAlreadyReceivedState(sentState) && options.force !== true) {
    throw new WPPError(
      'group_history_already_sent',
      `Participant '${participant.id._serialized}' already received the group history (state=${sentState}); use force: true to send again`
    );
  }

  // `send: {}` keeps WhatsApp's defaults, just like the native flow does.
  await sendGroupHistoryToNewMember({
    chat: groupChat,
    newMemberWid: participant.id,
    send: {},
    surface: (options.surface ??
      GroupHistoryNewMemberSurface.ContactCard) as GroupHistoryNewMemberSurface,
  });

  return true;
}
