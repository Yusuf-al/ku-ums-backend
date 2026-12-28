export interface IDiscipline {
  name: string;
  code: string;
  description?: string | null;
  email?: string | null;
  phone?: string | null;
  schoolId?: string;
  schoolName: string;
}

export interface ICreateDiscipline {
  name: string;
  code: string;
  description?: string | null;
  email?: string | null;
  phone?: string | null;
  schoolId: string;
}

export type IUpdateDiscipline = Partial<Omit<ICreateDiscipline, "schoolId">>;

export interface IProgram {
  name: string;
  years: string | null; // "1.5", "3-5"
  offeredCredits: string | null; // "77/68/68" = by thesis type
  requiredCredits: string | null;
}

/** Discipline.overview: what the student handbook says about a discipline */
export interface IDisciplineOverview {
  iscedCode: string;
  vision: string;
  mission: string[];
  objectives: string[];
  highlights: string[];
  programs: IProgram[];
  facilities: { label: string; count: number }[];
  labs: string[];
  faculty: {
    professor?: number;
    associateProfessor?: number;
    assistantProfessor?: number;
    lecturer?: number;
  };
  studentTeacherRatio: string;
}
