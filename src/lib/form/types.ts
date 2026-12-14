export type Primitive = string | number | boolean | null | undefined;

export type Condition =
  | { field: string; op: "eq" | "neq" | "in" | "includes" | "includesAny" | "notEmpty"; value?: unknown }
  | { not: Condition }
  | { all: Condition[] }
  | { any: Condition[] };

export interface Option {
  value: string;
  label: string;
}

export type FieldType =
  | "text"
  | "textarea"
  | "email"
  | "tel"
  | "date"
  | "currency"
  | "number"
  | "select"
  | "radio"
  | "checkbox"
  | "checkbox_group"
  | "repeater"
  | "file"
  | "signature"
  | "computed"
  | "content_block";

export interface Field {
  id: string;
  label: string;
  type: FieldType;
  required: boolean;
  requiredBasis?: "document" | "inferred";
  showIf?: Condition;
  requiredIf?: Condition;
  options?: Option[] | "US_STATES";
  optionsFrom?: string;
  helpText?: string;
  placeholder?: string;
  note?: string;
  sensitive?: boolean;
  addedControl?: boolean;
  readOnly?: boolean;
  default?: unknown;
  validation?: {
    pattern?: string;
    format?: "us_phone";
    min?: number;
    max?: number;
    minDate?: string;
    maxDate?: string;
    minAgeYears?: number;
  };
  maxLength?: number;
  minSelected?: number;
  exclusiveOption?: string;
  minItems?: number;
  maxItems?: number;
  itemFields?: Field[];
  seedFrom?: string;
  prefillFrom?: { field: string; map: Record<string, string> };
  accept?: string[];
  maxFileMB?: number;
  maxFiles?: number;
  inputMode?: string;
  text?: string;
  items?: string[];
  ordered?: boolean;
  formula?: string;
  format?: string;
  flags?: Record<string, string>;
  mustMatch?: string;
  esignConsentText?: string;
  min?: number;
  step?: number;
  currency?: string;
}

export interface Group {
  id: string;
  title: string | null;
  layout?: string;
  fields: Field[];
}

export interface Step {
  id: string;
  number: number;
  title: string;
  showIf?: Condition;
  helpText?: string;
  intro?: string;
  notice?: string;
  fields?: Field[];
  groups?: Group[];
}

export interface FormSchema {
  $schemaVersion: string;
  formId: string;
  title: string;
  organization: string;
  subtitle: string;
  notices: { id: string; text: string; style: string }[];
  introContent: { mission: string; vision: string };
  steps: Step[];
  officeUseOnly: { fields: Field[]; finalReviewReminder: string };
}

export type Answers = Record<string, unknown>;

export interface UploadedFileRef {
  id: string;
  name: string;
  size: number;
  mime: string;
}
