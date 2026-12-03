import { describe, expect, it } from "vitest";
import { isTeacherSignupAllowed } from "../lib/supabase/client";

describe("teacher signup", () => {
  it("hides sign-up unless the env flag is exactly true", () => {
    expect(isTeacherSignupAllowed({})).toBe(false);
    expect(isTeacherSignupAllowed({ NEXT_PUBLIC_ALLOW_TEACHER_SIGNUP: "false" })).toBe(false);
    expect(isTeacherSignupAllowed({ NEXT_PUBLIC_ALLOW_TEACHER_SIGNUP: "1" })).toBe(false);
    expect(isTeacherSignupAllowed({ NEXT_PUBLIC_ALLOW_TEACHER_SIGNUP: "true" })).toBe(true);
  });
});
