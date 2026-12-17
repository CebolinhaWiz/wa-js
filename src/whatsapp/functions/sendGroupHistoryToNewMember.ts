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

import { ChatModel, Wid } from '..';
import type { GroupHistoryNewMemberSurface } from '../enums';
import { exportModule } from '../exportModule';

/**
 * Payload handed over to WhatsApp's group history builders.
 *
 * Omit every field to keep WhatsApp's defaults (full 30 day window ending now),
 * which is how the native UI calls it.
 */
export interface GroupHistorySendPayload {
  selectedMessageCount?: number;
  targetStartMessageTime?: number;
}

/** @whatsapp WAWebGroupHistoryNewMemberSendAction */
export declare function sendGroupHistoryToNewMember(options: {
  chat: ChatModel;
  newMemberWid: Wid;
  send: GroupHistorySendPayload;
  surface: GroupHistoryNewMemberSurface;
}): Promise<void>;

exportModule(
  exports,
  {
    sendGroupHistoryToNewMember: 'sendGroupHistoryToNewMember',
  },
  (m) => !!(m.sendGroupHistoryToNewMember && m.sendGroupHistoryToNewMembers)
);
