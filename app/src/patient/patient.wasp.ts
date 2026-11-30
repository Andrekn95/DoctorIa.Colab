import { action, page, query, route, type Spec } from "@wasp.sh/spec";

import { PatientDashboard } from "./pages/PatientDashboard" with { type: "ref" };
import { LinkPatientPage } from "./pages/LinkPatientPage" with { type: "ref" };

import {
  getPatientAppointments,
  getPatientClinicalHistory,
  getMyLinkRequestStatus,
  getActiveDoctorsForPatient,
  getPublicSpecialistsDirectory,
} from "./queries" with { type: "ref" };
import {
  updateMyPatientProfile,
  requestPatientAppointment,
} from "./actions" with { type: "ref" };
import {
  listMisDependientes,
  manageFamiliarDependiente,
} from "./dependientes" with { type: "ref" };

export const patientSpec: Spec = [
  action(updateMyPatientProfile, {
    entities: ["SyntheticPatient", "User", "AuditLog"],
  }),
  action(requestPatientAppointment, {
    entities: [
      "SyntheticPatient",
      "Cita",
      "User",
      "AuditLog",
      "MedicoPatientAccess",
      "FamiliarDependiente",
    ],
  }),
  action(manageFamiliarDependiente, {
    entities: ["SyntheticPatient", "FamiliarDependiente", "AuditLog"],
  }),
  query(listMisDependientes, {
    entities: ["SyntheticPatient", "FamiliarDependiente"],
  }),
  query(getActiveDoctorsForPatient, {
    entities: ["User"],
  }),
  query(getPublicSpecialistsDirectory, {
    entities: ["User"],
  }),
  query(getPatientAppointments, {
    entities: ["SyntheticPatient", "Cita", "User", "FamiliarDependiente"],
  }),
  query(getPatientClinicalHistory, {
    entities: ["SyntheticPatient", "ClinicalNote", "Epicrisis", "User"],
  }),
  query(getMyLinkRequestStatus, {
    entities: ["PatientLinkRequest", "SyntheticPatient", "User"],
  }),

  route(
    "PatientDashboardRoute",
    "/patient/dashboard",
    page(PatientDashboard),
  ),
  route(
    "PatientLinkRoute",
    "/patient/link",
    page(LinkPatientPage, { authRequired: true }),
  ),
];
