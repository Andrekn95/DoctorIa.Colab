import { api, app, page, route } from "@wasp.sh/spec";

import { App } from "./src/client/App" with { type: "ref" };
import { NotFoundPage } from "./src/client/components/NotFoundPage" with { type: "ref" };
import { serverEnvValidationSchema } from "./src/env" with { type: "ref" };
import { LandingPage } from "./src/landing-page/LandingPage" with { type: "ref" };
import { RootPortalPage } from "./src/patient/pages/RootPortalPage" with { type: "ref" };
import { PendingRoleActivationPage } from "./src/patient/pages/PendingRoleActivationPage" with { type: "ref" };
import { PostLoginPage } from "./src/patient/pages/PostLoginPage" with { type: "ref" };
import { PrivacyPolicyPage } from "./src/legal/PrivacyPolicyPage" with { type: "ref" };
import { TermsOfServicePage } from "./src/legal/TermsOfServicePage" with { type: "ref" };
import { seedSyntheticClinicalData } from "./src/server/scripts/dbSeeds" with { type: "ref" };
import { seedDemoAgendaLauraMendez } from "./src/server/scripts/demoAgendaSeed" with { type: "ref" };
import { serverMiddlewareFn } from "./src/server/serverMiddleware" with { type: "ref" };
import { setupServer } from "./src/serverSetup" with { type: "ref" };
import { setupClient } from "./src/clientSetup" with { type: "ref" };
import { reportClientErrorApi } from "./src/server/clientErrorApi" with { type: "ref" };
import { webSocketFn } from "./src/server/webSocket" with { type: "ref" };

import { authConfig, authSpec } from "./src/auth/auth.wasp";
import { clinicalSpec } from "./src/clinical/clinical.wasp";
import { patientSpec } from "./src/patient/patient.wasp";
import { head } from "./src/client/head.wasp";
import { emailSender } from "./src/server/emailSender.wasp";
import { userSpec } from "./src/user/user.wasp";
import { serverJobsSpec } from "./src/server/jobs.wasp";

export default app({
  name: "DoctorIA",
  wasp: { version: "^0.25.0" },
  title: "DoctorIA",
  head,
  auth: authConfig,
  db: {
    seeds: [
      seedSyntheticClinicalData,
      seedDemoAgendaLauraMendez,
    ],
  },
  client: {
    rootComponent: App,
    setupFn: setupClient,
  },
  server: {
    envValidationSchema: serverEnvValidationSchema,
    middlewareConfigFn: serverMiddlewareFn,
    setupFn: setupServer,
  },
  emailSender,
  // Avisos de cambios de agenda sin polling (src/server/webSocket.ts).
  webSocket: {
    fn: webSocketFn,
    autoConnect: true,
  },
  spec: [
    route("LandingPageRoute", "/", page(RootPortalPage)),
    route("ProductPageRoute", "/producto", page(LandingPage), { prerender: true }),
    route("PendingActivationRoute", "/pending-activation", page(PendingRoleActivationPage, { authRequired: true })),
    route("PostLoginRoute", "/post-login", page(PostLoginPage)),
    route("PrivacyPolicyRoute", "/privacidad", page(PrivacyPolicyPage)),
    route("TermsOfServiceRoute", "/terminos", page(TermsOfServicePage)),
    route("NotFoundRoute", "*", page(NotFoundPage)),
    api("POST", "/api/client-errors", reportClientErrorApi),
    authSpec,
    userSpec,
    clinicalSpec,
    patientSpec,
    serverJobsSpec,
  ],
});
