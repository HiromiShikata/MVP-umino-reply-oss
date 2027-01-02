import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PhoneNumberAssignmentDto } from '../../../../../src/contract/v1/dto';
import { PhoneNumberAssignmentSection } from './PhoneNumberAssignmentSection';

const assignment: PhoneNumberAssignmentDto = {
  phoneNumber: '+815000000001',
  assignedAt: '2027-01-01T00:00:00.000Z',
};

describe('PhoneNumberAssignmentSection', () => {
  it('shows the transfer destination and its contact-number restriction', () => {
    render(<PhoneNumberAssignmentSection assignment={assignment} />);

    expect(screen.getByRole('heading', { name: /転送先の番号/ })).toBeInTheDocument();
    expect(screen.getByText('+815000000001')).toBeInTheDocument();
    expect(screen.getByText('この番号は連絡先として公表できない番号です')).toBeInTheDocument();
    expect(screen.getByText(/既存の番号からこの番号へ転送されます/)).toBeInTheDocument();
  });
});
