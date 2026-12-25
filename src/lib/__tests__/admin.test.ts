import { describe, expect, it } from "vitest";
import {
  PROPERTY_DOC_MAX_BYTES,
  attendanceActionSchema,
  createAccessRequestSchema,
  createDocUploadUrlSchema,
  createRoleSchema,
  inviteEmployeeSchema,
  reviewAccessRequestSchema,
  setRolePermissionsSchema,
  updateEmployeeSchema,
  updatePropertyDocumentSchema,
  updateVerificationRulesSchema,
  verificationPropertyActionSchema,
} from "@/lib/validators/admin";

describe("admin validators", () => {
  it("validates property document upload url requests and rejects oversized files", () => {
    const ok = createDocUploadUrlSchema.safeParse({
      filename: "khata.pdf",
      contentType: "application/pdf",
      size: 1024 * 1024,
    });
    expect(ok.success).toBe(true);

    const tooLarge = createDocUploadUrlSchema.safeParse({
      filename: "khata.pdf",
      contentType: "application/pdf",
      size: PROPERTY_DOC_MAX_BYTES + 1,
    });
    expect(tooLarge.success).toBe(false);

    const badMime = createDocUploadUrlSchema.safeParse({
      filename: "script.exe",
      contentType: "application/x-msdownload",
      size: 1000,
    });
    expect(badMime.success).toBe(false);
  });

  it("requires a rejection note when rejecting a property document", () => {
    const missingNote = updatePropertyDocumentSchema.safeParse({
      status: "rejected",
    });
    expect(missingNote.success).toBe(false);

    const shortNote = updatePropertyDocumentSchema.safeParse({
      status: "rejected",
      note: "a",
    });
    expect(shortNote.success).toBe(false);

    const validReject = updatePropertyDocumentSchema.safeParse({
      status: "rejected",
      note: "Blurry scan, please re-upload",
    });
    expect(validReject.success).toBe(true);

    const validVerify = updatePropertyDocumentSchema.safeParse({
      status: "verified",
    });
    expect(validVerify.success).toBe(true);
  });

  it("validates verification property actions and rules", () => {
    expect(
      verificationPropertyActionSchema.safeParse({ action: "approve" }).success,
    ).toBe(true);
    expect(
      verificationPropertyActionSchema.safeParse({
        action: "request_documents",
        note: "Need latest tax receipt",
      }).success,
    ).toBe(true);

    const validRules = updateVerificationRulesSchema.safeParse({
      property_type: "plot",
      rules: [
        {
          doc_type: "approved_plan",
          label: "Approved layout / conversion order",
          is_required: true,
        },
      ],
    });
    expect(validRules.success).toBe(true);

    const emptyRules = updateVerificationRulesSchema.safeParse({
      property_type: "plot",
      rules: [],
    });
    expect(emptyRules.success).toBe(false);
  });

  it("validates role creation and permission grid updates", () => {
    expect(
      createRoleSchema.safeParse({ name: "Operations Lead", sees_all: true }).success,
    ).toBe(true);
    expect(createRoleSchema.safeParse({ name: "A" }).success).toBe(false);

    expect(
      setRolePermissionsSchema.safeParse({
        grid: [
          {
            module: "properties",
            can_view: true,
            can_create: false,
            can_edit: false,
            can_delete: false,
          },
        ],
      }).success,
    ).toBe(true);

    expect(setRolePermissionsSchema.safeParse({ grid: [] }).success).toBe(false);
  });

  it("validates invite and update employee schemas with +91 phone numbers", () => {
    const validInvite = inviteEmployeeSchema.safeParse({
      email: "new.agent@slvproperties.in",
      full_name: "Ananya Rao",
      role_id: "11111111-1111-4111-8111-111111111111",
      job_title: "Field agent",
      phone: "+919876543210",
    });
    expect(validInvite.success).toBe(true);

    const badPhone = inviteEmployeeSchema.safeParse({
      email: "new.agent@slvproperties.in",
      full_name: "Ananya Rao",
      role_id: "11111111-1111-4111-8111-111111111111",
      phone: "9876543210",
    });
    expect(badPhone.success).toBe(false);

    expect(
      updateEmployeeSchema.safeParse({
        status: "suspended",
        phone: "",
      }).success,
    ).toBe(true);

    expect(
      updateEmployeeSchema.safeParse({
        status: "unknown",
      }).success,
    ).toBe(false);
  });

  it("validates attendance and access request schemas", () => {
    expect(attendanceActionSchema.safeParse({ action: "check_in" }).success).toBe(true);
    expect(attendanceActionSchema.safeParse({ action: "break" }).success).toBe(false);

    expect(
      createAccessRequestSchema.safeParse({
        module: "reports",
        reason: "Need quarterly conversion metrics for weekly review",
      }).success,
    ).toBe(true);
    expect(
      createAccessRequestSchema.safeParse({
        module: "reports",
        reason: "pls",
      }).success,
    ).toBe(false);

    expect(
      reviewAccessRequestSchema.safeParse({
        status: "approved",
        review_note: "Granted for Q4",
      }).success,
    ).toBe(true);
  });
});
