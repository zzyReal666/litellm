import React from "react";
import i18n from "@/lib/i18n";
import { Input } from "@/components/ui/input";

interface NumericalInputProps {
  step?: number;
  style?: React.CSSProperties;
  placeholder?: string;
  min?: number;
  max?: number;
  maxLength?: number;
  maxDecimals?: number;
  onChange?: (event: React.ChangeEvent<HTMLInputElement>) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

// A native number input ignores maxLength, so the digit cap is enforced by
// rejecting the edit when the new value would exceed it. The integer part is
// what the cap applies to; decimals are capped separately when maxDecimals is set.
const INTEGER_ONLY = /^\d*$/;
const AMOUNT_SHAPE = /^\d*(\.\d*)?$/;

// Malformed input is left untouched so the form validator can report it; only
// the digit caps are applied, otherwise a "-1" would silently become "1".
const capNumericText = (value: string, maxLength: number, maxDecimals?: number): string => {
  const shape = maxDecimals === undefined ? INTEGER_ONLY : AMOUNT_SHAPE;
  if (!shape.test(value)) {
    return value;
  }
  const [integerPartRaw, decimalPartRaw] = value.split(".");
  const integerPart = (integerPartRaw ?? "").slice(0, maxLength);
  if (decimalPartRaw === undefined) {
    return integerPart;
  }
  const decimals = decimalPartRaw.slice(0, maxDecimals ?? 0);
  return decimals.length > 0 ? `${integerPart}.${decimals}` : integerPart;
};

/**
 * A reusable numerical input component
 * @param {Object} props - Component props
 * @param {number} [props.step=0.01] - Step increment for the input
 * @param {Object} [props.style] - Custom styles to apply
 * @param {string} [props.placeholder="Enter a numerical value"] - Placeholder text
 * @param {number} [props.min] - Minimum value
 * @param {number} [props.max] - Maximum value
 * @param {number} [props.maxLength] - Maximum integer digit count; excess digits are rejected
 * @param {number} [props.maxDecimals] - Maximum decimal places kept from the value
 * @param {Function} [props.onChange] - On change handler
 * @param {any} props.rest - Additional props passed to Input
 */
const NumericalInput = React.forwardRef<HTMLInputElement, NumericalInputProps>(
  (
    {
      step = 0.01,
      style = { width: "100%" },
      placeholder = i18n.t("shared.numericalInput.placeholder", { defaultValue: "Enter a numerical value" }),
      min,
      max,
      maxLength,
      maxDecimals,
      onChange,
      ...rest
    },
    ref,
  ) => {
    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      if (maxLength !== undefined) {
        const next = capNumericText(event.currentTarget.value, maxLength, maxDecimals);
        if (next !== event.currentTarget.value) {
          event.currentTarget.value = next;
        }
      }
      onChange?.(event);
    };

    return (
      <Input
        ref={ref}
        type="number"
        onWheel={(event) => event.currentTarget.blur()}
        step={step}
        style={style}
        placeholder={placeholder}
        min={min}
        max={max}
        onChange={handleChange}
        {...rest}
      />
    );
  },
);
NumericalInput.displayName = "NumericalInput";

export default NumericalInput;
