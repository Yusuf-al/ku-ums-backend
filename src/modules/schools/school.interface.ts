export interface ISchool {
  name: string;
  code: string;
  description?: string | null;
  email?: string | null;
  phone?: string | null;
}

export interface IUpdateSchool {
  name?: string;
  code?: string;
  description?: string | null;
  email?: string | null;
  phone?: string | null;
}
