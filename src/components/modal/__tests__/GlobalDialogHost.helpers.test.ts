import { describe, expect, it } from "vitest";
import {
  extractDialogErrorMessage,
  normalizeAlertOptions,
  normalizeConfirmOptions,
  normalizePromptOptions,
  validatePromptValue,
} from "../dialogHelpers";

const DEFAULT_MESSAGES = {
  emptyInputError: "내용을 입력해 주세요.",
  maxLengthError: (max: number) => `최대 ${max}자까지 입력할 수 있어요.`,
  fallbackError: "처리에 실패했어요. 다시 시도해 주세요.",
};

describe("dialogHelpers 정규화 및 검증 로직", () => {
  it("normalizeAlertOptions는 문자열 단축형과 기본 옵션을 올바르게 정규화한다", () => {
    const short = normalizeAlertOptions("저장했어요.");
    expect(short.description).toBe("저장했어요.");
    expect(short.confirmVariant).toBe("primary");
    expect(short.closeOnOverlayClick).toBe(true);
    expect(short.closeOnEscape).toBe(true);
    expect(short.closeOnBack).toBe(true);

    const custom = normalizeAlertOptions({
      title: "오류",
      description: "다시 시도해 주세요.",
      confirmVariant: "danger",
      closeOnOverlayClick: false,
    });
    expect(custom.confirmVariant).toBe("danger");
    expect(custom.closeOnOverlayClick).toBe(false);
  });

  it("normalizeConfirmOptions는 문자열 단축형과 기본 옵션을 올바르게 정규화한다", () => {
    const short = normalizeConfirmOptions("삭제할까요?");
    expect(short.description).toBe("삭제할까요?");
    expect(short.confirmVariant).toBe("primary");
    expect(short.cancelVariant).toBe("secondary");
    expect(short.closeOnOverlayClick).toBe(true);
    expect(short.closeOnEscape).toBe(true);
    expect(short.closeOnBack).toBe(true);
  });

  it("normalizePromptOptions는 실수 닫힘 방지를 위해 closeOnOverlayClick 기본값을 false로 둔다", () => {
    const short = normalizePromptOptions("사유 입력");
    expect(short.description).toBe("사유 입력");
    expect(short.defaultValue).toBe("");
    expect(short.inputType).toBe("text");
    expect(short.trim).toBe(true);
    expect(short.allowEmpty).toBe(false);
    expect(short.closeOnOverlayClick).toBe(false);
    expect(short.closeOnEscape).toBe(true);
    expect(short.closeOnBack).toBe(true);
  });

  it("validatePromptValue는 trim·allowEmpty·maxLength 규칙을 검증한다", async () => {
    const trimmed = await validatePromptValue(
      "  안녕하세요  ",
      { trim: true, allowEmpty: false },
      DEFAULT_MESSAGES,
    );
    expect(trimmed).toEqual({ valid: true, value: "안녕하세요" });

    const blankOnly = await validatePromptValue(
      "   ",
      { trim: true, allowEmpty: false },
      DEFAULT_MESSAGES,
    );
    expect(blankOnly).toEqual({
      valid: false,
      error: "내용을 입력해 주세요.",
    });

    const preserveSpace = await validatePromptValue(
      "  그대로  ",
      { trim: false, allowEmpty: false },
      DEFAULT_MESSAGES,
    );
    expect(preserveSpace).toEqual({ valid: true, value: "  그대로  " });

    const allowEmpty = await validatePromptValue(
      "   ",
      { trim: true, allowEmpty: true },
      DEFAULT_MESSAGES,
    );
    expect(allowEmpty).toEqual({ valid: true, value: "" });

    const tooLong = await validatePromptValue(
      "123456",
      { trim: true, allowEmpty: false, maxLength: 5 },
      DEFAULT_MESSAGES,
    );
    expect(tooLong).toEqual({
      valid: false,
      error: "최대 5자까지 입력할 수 있어요.",
    });
  });

  it("validatePromptValue는 동기/비동기 validate 실패 메시지와 예외를 처리한다", async () => {
    const syncFail = await validatePromptValue(
      "abc",
      {
        trim: true,
        allowEmpty: false,
        validate: (v) => (v.length < 4 ? "4자 이상 입력해 주세요." : null),
      },
      DEFAULT_MESSAGES,
    );
    expect(syncFail).toEqual({
      valid: false,
      error: "4자 이상 입력해 주세요.",
    });

    const asyncPass = await validatePromptValue(
      "valid-name",
      {
        trim: true,
        allowEmpty: false,
        validate: async () => null,
      },
      DEFAULT_MESSAGES,
    );
    expect(asyncPass).toEqual({ valid: true, value: "valid-name" });

    const thrownError = await validatePromptValue(
      "test",
      {
        trim: true,
        allowEmpty: false,
        validate: async () => {
          throw new Error("중복 확인에 실패했어요.");
        },
      },
      DEFAULT_MESSAGES,
    );
    expect(thrownError).toEqual({
      valid: false,
      error: "중복 확인에 실패했어요.",
    });
  });

  it("extractDialogErrorMessage는 Axios 응답·Error·문자열·폴백 순으로 메시지를 추출한다", () => {
    expect(
      extractDialogErrorMessage(
        { response: { data: { message: "이미 등록된 값이에요." } } },
        "폴백",
      ),
    ).toBe("이미 등록된 값이에요.");

    expect(extractDialogErrorMessage(new Error("네트워크 오류"), "폴백")).toBe(
      "네트워크 오류",
    );

    expect(extractDialogErrorMessage("직접 메시지", "폴백")).toBe(
      "직접 메시지",
    );

    expect(extractDialogErrorMessage(null, "폴백")).toBe("폴백");
    expect(extractDialogErrorMessage(undefined, "폴백")).toBe("폴백");
    expect(extractDialogErrorMessage("   ", "폴백")).toBe("폴백");
  });
});
