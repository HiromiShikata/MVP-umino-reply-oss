import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { DirectoryImportResponse } from '../../../../../src/contract/v1/dto';
import { OrganizationImportManagement } from './OrganizationImportManagement';

const renderManagement = (result: DirectoryImportResponse | null, onSubmit = vi.fn(async () => {})) =>
  render(
    <MemoryRouter>
      <OrganizationImportManagement history={[]} result={result} message={null} onSubmit={onSubmit} />
    </MemoryRouter>,
  );

const selectCsv = (csv: string) => {
  const file = new File([csv], 'organizations.csv', { type: 'text/csv' });
  Object.defineProperty(file, 'text', { value: () => Promise.resolve(csv) });
  fireEvent.change(screen.getByLabelText('CSV ファイル'), { target: { files: [file] } });
};

describe('organization import management', () => {
  it('submits the selected CSV and renders registered and registrable rows in both layouts', async () => {
    const onSubmit = vi.fn(async () => {});
    const view = renderManagement(null, onSubmit);
    const csv = '組織名,上位の組織\n本社,\n新規組織,';
    selectCsv(csv);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(csv, 'validate'));

    const result: DirectoryImportResponse = {
      importId: 'import-1',
      rowCount: 2,
      errorCount: 0,
      status: 'validated',
      errors: [],
      registeredRows: [2],
    };
    view.rerender(
      <MemoryRouter>
        <OrganizationImportManagement history={[]} result={result} message={null} onSubmit={onSubmit} />
      </MemoryRouter>,
    );
    expect(screen.getAllByText('登録済み')).toHaveLength(2);
    expect(screen.getAllByText('登録可能')).toHaveLength(2);
    expect(screen.getByRole('button', { name: '1件を登録' }).hasAttribute('disabled')).toBe(false);
    expect(onSubmit).toHaveBeenCalledWith(csv, 'validate');
  });

  it('shows the exact empty-name error and disables registration when a row is invalid', async () => {
    const result: DirectoryImportResponse = {
      importId: 'import-2',
      rowCount: 1,
      errorCount: 1,
      status: 'rejected',
      errors: [{ row: 2, reason: '組織名なし' }],
      registeredRows: [],
    };
    const csv = '組織名,上位の組織\n,';
    const onSubmit = vi.fn(async () => {});
    const view = renderManagement(null, onSubmit);
    selectCsv(csv);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(csv, 'validate'));
    view.rerender(
      <MemoryRouter>
        <OrganizationImportManagement history={[]} result={result} message={null} onSubmit={vi.fn(async () => {})} />
      </MemoryRouter>,
    );
    expect(screen.getAllByText('組織名なし')).toHaveLength(2);
    expect(screen.getByRole('button', { name: '0件を登録' }).hasAttribute('disabled')).toBe(true);
  });
});
