export type SendTo = "home" | "office";

export interface JointName {
  firstName: string;
  firstKana: string;
  honorific: string;
  print: boolean;
}

export interface Contact {
  id: number;
  lastName: string;
  firstName: string;
  lastKana: string;
  firstKana: string;
  honorific: string;
  sendTo: SendTo;
  homeZip: string;
  homeAddress1: string;
  homeAddress2: string;
  company: string;
  companyKana: string;
  department: string;
  title: string;
  officeZip: string;
  officeAddress1: string;
  officeAddress2: string;
  phone: string;
  email: string;
  category: string;
  note: string;
  active: boolean;
  source: string;
  joints: JointName[];
}

export type ContactInput = Omit<Contact, "id">;

export interface Mailing {
  contactId: number;
  year: number;
  planned: boolean;
  printedAt: string | null;
  sentAt: string | null;
  receivedAt: string | null;
  mourning: boolean;
  note: string;
}

export interface Sender {
  company: string;
  representativeTitle: string;
  representativeName: string;
  zip: string;
  address1: string;
  address2: string;
  phone: string;
  fax: string;
}

export type NumberStyle = "kanji" | "no";

export interface PrintSettings {
  font: string;
  offsetXmm: number;
  offsetYmm: number;
  numberStyle: NumberStyle;
}

export function emptyContact(): ContactInput {
  return {
    lastName: "", firstName: "", lastKana: "", firstKana: "", honorific: "様",
    sendTo: "home", homeZip: "", homeAddress1: "", homeAddress2: "",
    company: "", companyKana: "", department: "", title: "",
    officeZip: "", officeAddress1: "", officeAddress2: "",
    phone: "", email: "", category: "", note: "", active: true, source: "manual", joints: [],
  };
}

export function emptySender(): Sender {
  return { company: "", representativeTitle: "", representativeName: "", zip: "", address1: "", address2: "", phone: "", fax: "" };
}

export function defaultPrintSettings(): PrintSettings {
  return { font: "Yu Mincho", offsetXmm: 0, offsetYmm: 0, numberStyle: "kanji" };
}
