import { beforeEach, describe, expect, it } from "vitest";
import { useDialogStore } from "../useDialogStore";
import { dialog } from "../../utils/dialog";
import { useDialog } from "../../hooks/useDialog";

describe("useDialogStore 및 전역 dialog API 검증", () => {
  beforeEach(() => {
    useDialogStore.getState().closeAll();
  });

  it("dialog.alert 문자열 단축 호출 및 옵션 객체 호출이 void로 resolve된다", async () => {
    const firstPromise = dialog.alert("저장했어요.");
    let active = useDialogStore.getState().queue[0];
    expect(active?.kind).toBe("alert");
    expect(active?.options.description).toBe("저장했어요.");

    useDialogStore.getState().resolveById(active.id, { kind: "alert" });
    await expect(firstPromise).resolves.toBeUndefined();

    const secondPromise = dialog.alert({
      title: "안내",
      description: "확인이 필요해요.",
      confirmText: "알겠어요",
    });
    active = useDialogStore.getState().queue[0];
    expect(active?.kind).toBe("alert");
    expect(active?.options.title).toBe("안내");
    expect(active?.options.confirmText).toBe("알겠어요");

    useDialogStore.getState().resolveById(active.id, { kind: "alert" });
    await expect(secondPromise).resolves.toBeUndefined();
    expect(useDialogStore.getState().queue).toHaveLength(0);
  });

  it("dialog.confirm 확인(true)과 취소(false) 결과를 반환한다", async () => {
    const confirmTrue = dialog.confirm("삭제할까요?");
    const first = useDialogStore.getState().queue[0];
    expect(first?.kind).toBe("confirm");
    useDialogStore
      .getState()
      .resolveById(first.id, { kind: "confirm", value: true });
    await expect(confirmTrue).resolves.toBe(true);

    const confirmFalse = dialog.confirm({
      title: "로그아웃",
      description: "정말 나갈까요?",
    });
    const second = useDialogStore.getState().queue[0];
    expect(second?.kind).toBe("confirm");
    useDialogStore
      .getState()
      .resolveById(second.id, { kind: "confirm", value: false });
    await expect(confirmFalse).resolves.toBe(false);
  });

  it("dialog.prompt 입력값 반환 및 취소(null) 결과를 반환한다", async () => {
    const submitPromise = dialog.prompt({
      title: "닉네임 변경",
      placeholder: "새 닉네임",
      defaultValue: "유니돔",
    });
    const first = useDialogStore.getState().queue[0];
    expect(first?.kind).toBe("prompt");
    useDialogStore
      .getState()
      .resolveById(first.id, { kind: "prompt", value: "새닉네임" });
    await expect(submitPromise).resolves.toBe("새닉네임");

    const cancelPromise = dialog.prompt("사유를 입력해 주세요.");
    const second = useDialogStore.getState().queue[0];
    expect(second?.kind).toBe("prompt");
    useDialogStore
      .getState()
      .resolveById(second.id, { kind: "prompt", value: null });
    await expect(cancelPromise).resolves.toBeNull();
  });

  it("alert → confirm → prompt 연속 호출 시 FIFO 순서로 하나씩 처리한다", async () => {
    const order: string[] = [];

    const p1 = dialog.alert("첫 번째").then(() => order.push("alert"));
    const p2 = dialog.confirm("두 번째").then((ok) => {
      order.push(`confirm:${ok}`);
      return ok;
    });
    const p3 = dialog.prompt("세 번째").then((val) => {
      order.push(`prompt:${val}`);
      return val;
    });

    expect(useDialogStore.getState().queue).toHaveLength(3);

    const first = useDialogStore.getState().queue[0];
    expect(first.kind).toBe("alert");
    useDialogStore.getState().resolveById(first.id, { kind: "alert" });
    await p1;

    const second = useDialogStore.getState().queue[0];
    expect(second.kind).toBe("confirm");
    useDialogStore
      .getState()
      .resolveById(second.id, { kind: "confirm", value: true });
    await expect(p2).resolves.toBe(true);

    const third = useDialogStore.getState().queue[0];
    expect(third.kind).toBe("prompt");
    useDialogStore
      .getState()
      .resolveById(third.id, { kind: "prompt", value: "입력완료" });
    await expect(p3).resolves.toBe("입력완료");

    expect(order).toEqual(["alert", "confirm:true", "prompt:입력완료"]);
    expect(useDialogStore.getState().queue).toHaveLength(0);
  });

  it("동일 kind + dedupeKey 중복 호출은 큐를 1개로 합쳐 같은 결과를 공유하고, 다른 kind는 분리한다", async () => {
    const p1 = dialog.confirm({
      description: "세션이 만료됐어요.",
      dedupeKey: "session-expired",
    });
    const p2 = dialog.confirm({
      description: "세션이 만료됐어요.",
      dedupeKey: "session-expired",
    });
    const pAlertSameKey = dialog.alert({
      description: "별도 안내",
      dedupeKey: "session-expired",
    });

    const queue = useDialogStore.getState().queue;
    expect(queue).toHaveLength(2);
    expect(queue[0].kind).toBe("confirm");
    expect(queue[0].resolvers).toHaveLength(2);
    expect(queue[1].kind).toBe("alert");

    useDialogStore
      .getState()
      .resolveById(queue[0].id, { kind: "confirm", value: true });
    await expect(p1).resolves.toBe(true);
    await expect(p2).resolves.toBe(true);

    useDialogStore.getState().resolveById(queue[1].id, { kind: "alert" });
    await expect(pAlertSameKey).resolves.toBeUndefined();
  });

  it("dialog.closeAll 호출 시 모든 대기 항목을 취소 기본값으로 resolve하고 큐를 비운다", async () => {
    const pAlert = dialog.alert("알림");
    const pConfirm = dialog.confirm("확인");
    const pPrompt = dialog.prompt("입력");

    expect(useDialogStore.getState().queue).toHaveLength(3);

    dialog.closeAll();

    expect(useDialogStore.getState().queue).toHaveLength(0);
    await expect(pAlert).resolves.toBeUndefined();
    await expect(pConfirm).resolves.toBe(false);
    await expect(pPrompt).resolves.toBeNull();
  });

  it("이미 닫힌 id에 대한 중복 resolveById 호출은 다음 큐 항목을 건드리지 않는다", async () => {
    const p1 = dialog.confirm("첫 번째");
    const p2 = dialog.confirm("두 번째");

    const firstId = useDialogStore.getState().queue[0].id;
    useDialogStore
      .getState()
      .resolveById(firstId, { kind: "confirm", value: true });
    // 동일 id 중복 호출
    useDialogStore
      .getState()
      .resolveById(firstId, { kind: "confirm", value: false });

    await expect(p1).resolves.toBe(true);
    expect(useDialogStore.getState().queue).toHaveLength(1);
    expect(useDialogStore.getState().queue[0].options.description).toBe(
      "두 번째",
    );

    const secondId = useDialogStore.getState().queue[0].id;
    // kind 불일치 호출 방어
    useDialogStore.getState().resolveById(secondId, { kind: "alert" });
    expect(useDialogStore.getState().queue).toHaveLength(1);

    useDialogStore
      .getState()
      .resolveById(secondId, { kind: "confirm", value: false });
    await expect(p2).resolves.toBe(false);
  });

  it("useDialog 훅은 동일한 전역 dialog 객체를 반환한다", () => {
    expect(useDialog()).toBe(dialog);
  });
});
