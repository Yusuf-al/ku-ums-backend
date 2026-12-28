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
