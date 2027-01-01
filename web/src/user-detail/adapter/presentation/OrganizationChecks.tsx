import { Building2 } from '@/shared/presentation/LucideIcons';

export type OrganizationOption = { readonly id: string; readonly name: string };

export const OrganizationChecks = ({
  label,
  organizations,
  selected,
  onToggle,
}: {
  readonly label: string;
  readonly organizations: readonly OrganizationOption[];
  readonly selected: readonly string[];
  readonly onToggle: (id: string) => void;
}) => (
  <fieldset className="flex flex-col gap-2">
    <legend className="sr-only">{label}</legend>
    {organizations.map((organization) => (
      <label key={organization.id} className="flex min-h-11 items-center gap-3 text-[15px]">
        <input
          type="checkbox"
          className="size-5"
          checked={selected.includes(organization.id)}
          onChange={() => onToggle(organization.id)}
        />
        <Building2 aria-hidden="true" className="size-4 text-muted" />
        <span>{organization.name}</span>
      </label>
    ))}
  </fieldset>
);
