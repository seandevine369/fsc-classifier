import raw from "../data/dummy-contracts.json";
import { getByCode } from "./fsc";

export type Contract = {
  id: string;
  solicitationNumber: string;
  title: string;
  description: string;
  agency: string;
  fscCodes: string[];
  value: number;
  postedDate: string;
  responseDate: string;
  setAside: string;
  location: string;
};

export const CONTRACTS: Contract[] = raw as Contract[];

export function filterByCodes(codes: string[]): Contract[] {
  if (!codes.length) return [];
  const set = new Set(codes);
  return CONTRACTS.filter((c) => c.fscCodes.some((fsc) => set.has(fsc)));
}

// Attach full FSC titles for UI rendering.
export function enrichContract(c: Contract) {
  return {
    ...c,
    fscCodeDetails: c.fscCodes.map((code) => ({
      code,
      title: getByCode(code)?.title ?? code,
      groupCode: getByCode(code)?.groupCode,
      groupTitle: getByCode(code)?.groupTitle,
    })),
  };
}
