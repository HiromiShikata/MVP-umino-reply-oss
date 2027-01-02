export interface PhoneNumberVacancyNotifier {
  notifyNoVacancy(): Promise<void>;
  notifyLowVacancy(remaining: number): Promise<void>;
}
