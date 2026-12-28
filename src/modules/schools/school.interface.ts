export interface ISchool {
  name: string;
  code: string;
  description?: string | null;
  email?: string | null;
  phone?: string | null;
  location?: string | null;
}

export interface IUpdateSchool {
  name?: string;
  code?: string;
  description?: string | null;
  email?: string | null;
  phone?: string | null;
  location?: string | null;
}
