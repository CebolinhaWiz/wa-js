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

import { exportModule } from '../exportModule';

/**
 * Whether a `groupHistorySentState` means the participant already received
 * (or was already targeted by) the group history.
 *
 * WhatsApp returns `true` for `HISTORY_SENT` (2) and `NOTICE_SENT` (3) only;
 * `UNDEFINED` (0), `HISTORY_NOT_SENT` (1) and missing state are allowed.
 *
 * @whatsapp WAWebGroupHistoryPostJoinEligibility
 */
export declare function isAlreadyReceivedState(
  state: number | null | undefined
): boolean;

exportModule(
  exports,
  {
    isAlreadyReceivedState: 'isAlreadyReceivedState',
  },
  (m) => m.isAlreadyReceivedState
);
