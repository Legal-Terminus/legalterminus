import { z } from "zod";
import { VALID_ROLES } from "../config/roles.js";

// Reusable field primitives — trimmed, length-clamped, format-checked.
const name = z.string().trim().min(1).max(200);
export const email = z.string().trim().toLowerCase().email().max(254);
export const phone = z.string().trim().min(7).max(20).regex(/^[0-9+\-() ]+$/, "Invalid phone number");
const optShort = z.string().trim().max(100).optional();
const optLong = z.string().trim().max(200).optional();
const role = z.enum(VALID_ROLES);

/** What a client's contact person can be at the client (#205). */
export const CONTACT_DESIGNATIONS = ['Owner', 'Director', 'Accountant', 'Manager'];

// Profile fields shared/optional across roles. `.partial()`-friendly.
const profileFields = {
  designation: optShort,
  joiningDate: optShort,
  fathersName: optLong,
  dateOfBirth: optShort,
  address: z.string().trim().max(500).optional(),
  organisation: optLong,
  businessName: optLong,
  // #62: map a client to a handling professional and/or parent/group company, for
  // reporting "clients per professional / per group". Note this is the CLIENT's
  // free-text "Reference" (#150) — distinct from `professionalUid` below.
  professionalName: optLong,
  // #151: the staff professional this user reports to / is assigned under, picked
  // from the staff directory in the Role & Access section. Empty string clears it.
  professionalUid: z.string().trim().max(128).optional(),
  groupCompany: optLong,
  // #205: the client's contact person. `altPhone` is a second number for them;
  // `contactDesignation` is what they are at the client, from a fixed list so it
  // can be filtered and reported on. Distinct from `designation`, which is a
  // STAFF member's job title. An empty string clears either.
  altPhone: z.union([phone, z.literal('')]).optional(),
  contactDesignation: z.union([z.enum(CONTACT_DESIGNATIONS), z.literal('')]).optional(),
  gstNumber: z.string().trim().max(30).optional(),
  // #219: how often we file this client's GST returns. A matter and an email
  // are created for each period automatically. '' = we do not file them.
  gstReturnFrequency: z.union([z.enum(['monthly', 'quarterly']), z.literal('')]).optional(),
  panNumber: z.string().trim().max(20).optional(),
  tanNumber: z.string().trim().max(20).optional(),
  epfNumber: z.string().trim().max(30).optional(),
  esiNumber: z.string().trim().max(30).optional(),
  aadhaarNumber: z.string().trim().max(20).optional(),
  state: optShort,
  emailIds: z.array(email).max(20).optional(),
};

// POST /api/portal/users — role-aware required fields enforced via superRefine.
export const createUserSchema = z
  .object({
    name,
    email,
    phone,
    role,
    ...profileFields,
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.role !== "client" && !val.designation) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["designation"], message: "designation is required for staff roles" });
    }
    // #183: every CLIENT account must record who referred it. Enforced on create
    // only — updateUserSchema keeps it optional so the clients that predate this
    // rule stay editable (see ClientForm.tsx for the matching UI rule).
    // NB: the field is stored as `professionalName` but labelled "Reference" in the
    // UI (#150 renamed the label only, to avoid a data migration).
    if (val.role === "client" && !val.professionalName?.trim()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["professionalName"], message: "Reference is required when creating a client" });
    }
  });

// PATCH /api/portal/users/:uid — everything optional; role handled by controller authz.
export const updateUserSchema = z
  .object({
    name: name.optional(),
    phone: phone.optional(),
    role: role.optional(),
    ...profileFields,
  })
  .strict();

// POST /api/portal/users/:uid/reassign — bulk-move a user's work to another (E09-S04).
export const reassignWorkSchema = z
  .object({
    toUid: z.string().trim().min(1, "toUid is required"),
  })
  .strict();

// POST /api/portal/users/:uid/logins — add an ADDITIONAL login to a client
// organisation (#166). The new account is a real Firebase Auth user with its own
// password; `name` is optional and defaults to the email's local part.
export const clientLoginSchema = z
  .object({
    email,
    name: z.string().trim().max(120).optional(),
  })
  .strict();
