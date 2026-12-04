import React from 'react';
import { COUNTRIES, getCountry, maxLocalDigits } from '@/lib/phone';

export interface PhoneValue {
  /** ISO country code, e.g. "PE" */
  iso: string;
  /** National number, without the country code */
  number: string;
}

interface PhoneFieldProps {
  /** Id of the number input (the label should point to it with htmlFor) */
  id: string;
  value: PhoneValue;
  onChange: (value: PhoneValue) => void;
  error?: string | null;
  /** Helper text shown when there is no error */
  help?: string;
  disabled?: boolean;
  /** "sp" = client screens, "admin" = admin modals (global .input class), "plain" = login/register forms */
  variant?: 'sp' | 'admin' | 'plain';
}

const STYLES = {
  // Client screens: country prefix joined to the number field
  sp: {
    row: 'flex',
    select:
      'h-11 w-[132px] flex-none rounded-l-[11px] rounded-r-none border border-r-0 border-[#dfe6df] bg-[#f8faf7] px-2 text-xs text-[#536258] outline-none focus:border-[#73a386] focus:shadow-[0_0_0_3px_#1f674d12] disabled:opacity-60 sm:h-[45px]',
    input:
      'h-11 min-w-0 flex-1 rounded-l-none rounded-r-[11px] border bg-white px-3 text-[13px] font-medium text-sp-ink outline-none placeholder:text-[#a6b0a8] focus:border-[#73a386] focus:shadow-[0_0_0_3px_#1f674d12] disabled:opacity-60 sm:h-[45px]',
    ok: 'border-[#dfe6df]',
    bad: 'border-red-400',
    error: 'mt-1.5 text-xs text-red-600',
    help: 'mt-1.5 text-[10px] text-[#929d95]',
    placeholder: '999 999 999',
  },
  // Admin modals: global .input class, separate controls
  admin: {
    row: 'flex gap-2',
    select: 'input !w-[150px] flex-none',
    input: 'input !w-auto min-w-0 flex-1',
    ok: '',
    bad: 'border-red-300',
    error: 'mt-1 text-sm text-red-600',
    help: 'mt-1 text-xs text-gray-500',
    placeholder: '987654321',
  },
  // Login / register forms: same look as their gray/green inputs
  plain: {
    row: 'mt-1 flex',
    select:
      'w-[140px] flex-none rounded-l-lg border border-r-0 border-gray-300 bg-gray-50 px-2 py-3 text-sm text-gray-700 focus:z-10 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-500 disabled:opacity-60',
    input:
      'block min-w-0 flex-1 rounded-l-none rounded-r-lg border px-4 py-3 shadow-sm placeholder-gray-400 transition-colors focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-500 disabled:opacity-60',
    ok: 'border-gray-300',
    bad: 'border-red-400',
    error: 'mt-1 text-xs text-red-600',
    help: 'mt-1 text-xs text-gray-500',
    placeholder: '987654321',
  },
} as const;

/**
 * Country selector (Peru by default) + national number.
 * Controlled: the parent keeps { iso, number } and builds the stored value
 * with buildInternationalPhone().
 */
const PhoneField: React.FC<PhoneFieldProps> = ({
  id,
  value,
  onChange,
  error,
  help,
  disabled = false,
  variant = 'sp',
}) => {
  const s = STYLES[variant];
  const country = getCountry(value.iso);
  const errorId = `${id}-error`;
  const helpId = `${id}-help`;

  return (
    <div>
      <div className={s.row}>
        <select
          aria-label={'C\u00f3digo de pa\u00eds'}
          value={value.iso}
          disabled={disabled}
          onChange={(e) => onChange({ ...value, iso: e.target.value })}
          className={s.select}
        >
          {COUNTRIES.map((c) => (
            <option key={c.iso} value={c.iso}>
              {c.name} (+{c.dial})
            </option>
          ))}
        </select>
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder={value.iso === 'PE' ? s.placeholder : 'N\u00famero'}
          maxLength={maxLocalDigits(value.iso) + 4}
          value={value.number}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : helpId}
          onChange={(e) => onChange({ ...value, number: e.target.value })}
          className={`${s.input} ${error ? s.bad : s.ok}`}
        />
      </div>
      {error ? (
        <p id={errorId} role="alert" className={s.error}>
          {error}
        </p>
      ) : (
        <p id={helpId} className={s.help}>
          {help ?? `Se guardar\u00e1 con el c\u00f3digo +${country.dial}.`}
        </p>
      )}
    </div>
  );
};

export default PhoneField;