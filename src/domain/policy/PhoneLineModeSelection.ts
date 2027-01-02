import {
  currentPhoneReceptionMode,
  currentPhoneRecordingMode,
  type PhoneReceptionMode,
  type PhoneRecordingMode,
} from '../entity/phone-line/PhoneLineModes';
import type { PhoneReceptionState } from '../entity/service-release/PhoneReceptionState';

export interface PhoneLineModes {
  readonly receptionMode: PhoneReceptionMode;
  readonly recordingMode: PhoneRecordingMode;
}

export const effectivePhoneLineModes = (state: PhoneReceptionState, stored: PhoneLineModes): PhoneLineModes =>
  state === 'released'
    ? stored
    : { receptionMode: currentPhoneReceptionMode, recordingMode: currentPhoneRecordingMode };
