import rawCodes from "../data/fsc-codes.json";

export type FscCode = {
  code: string;
  title: string;
  description?: string;
  includes?: string;
  excludes?: string;
  notes?: string;
  groupCode?: string;
  groupTitle?: string;
};

export const FSC_CODES: FscCode[] = rawCodes as FscCode[];

export const FSC_CODE_SET = new Set(FSC_CODES.map((c) => c.code));

const BY_CODE = new Map(FSC_CODES.map((c) => [c.code, c]));

export const getByCode = (code: string): FscCode | undefined => BY_CODE.get(code);

export const isKnownCode = (code: string): boolean => FSC_CODE_SET.has(code);
