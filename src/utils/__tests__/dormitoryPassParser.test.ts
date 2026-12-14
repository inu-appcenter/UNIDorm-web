import { describe, expect, it } from "vitest";
import { parseDormitoryPassBatchPayload } from "../dormitoryPassParser";

const RS = String.fromCharCode(30);
const US = String.fromCharCode(31);

function makeSsv(
  params: string[],
  datasetName?: string,
  columns?: string[],
  rows?: string[][],
): string {
  const parts = ["SSV:UTF-8", ...params];
  if (datasetName && columns && rows) {
    parts.push(`Dataset:${datasetName}`);
    parts.push(`_RowType_${US}${columns.map((c) => `${c}:string(256)`).join(US)}`);
    for (const row of rows) {
      parts.push(`N${US}${row.join(US)}`);
    }
  }
  return parts.join(RS);
}

const basiYyTmSsv = makeSsv(
  ["ErrorCode:int=0"],
  "DS_YY_TMGBN",
  ["yy", "detaTmGbn", "tmGbn"],
  [["2026", "01", "10"]],
);

const commonCodesSsv = [
  makeSsv(
    ["ErrorCode:int=0"],
    "DS_DORM_GBN",
    ["code", "korCdNm"],
    [
      ["01", "제1기숙사"],
      ["03", "제2기숙사(BTL)"],
      ["05", "제3기숙사(BTL)"],
    ],
  ),
  makeSsv(
    [],
    "DS_APLY_DORM_ROOM_TYPE_GBN",
    ["code", "korCdNm"],
    [["02", "2인실"]],
  ),
  makeSsv(
    [],
    "DS_DORM_HY_SEQ_GBN",
    ["code", "korCdNm"],
    [["3", "3학년"]],
  ),
  makeSsv(
    [],
    "DS_DORM_PAY_GBN",
    ["code", "korCdNm"],
    [
      ["00", "미납"],
      ["01", "완납"],
    ],
  ),
  makeSsv(
    [],
    "DS_APLY_DORM_MVIN_TERM_GBN",
    ["code", "korCdNm"],
    [["10", "1학기(정규)"]],
  ),
].join(RS);

describe("dormitoryPassParser - 기숙사 합격조회 SSV 파서", () => {
  it("합격(dormPassGbn=01) 응답을 배정·납부·룸메이트 필드로 정확히 파싱하고 민감정보를 제외한다", () => {
    const passResultSsv = makeSsv(
      ["ErrorCode:int=0"],
      "DS_DMTY101",
      [
        "yy",
        "tmGbn",
        "dormPassGbn",
        "nm",
        "persNo",
        "deptNm",
        "dormHySeqGbn",
        "aplyDt",
        "dormGbn",
        "aplyDormRoomTypeGbn",
        "aplyDormMvinTermGbn",
        "domstuNo",
        "dormBdCd",
        "dormRoomCd",
        "dormBedCd",
        "totAmt",
        "fstAmt",
        "sndAmt",
        "partAplyYn",
        "flRecivYn",
        "flRecivDt",
        "printYn",
        "aplyRmmatePersNo",
        "aplyRmmatePersYn",
        "handpNo",
        "bankAcntNo",
        "email",
        "birthDt",
      ],
      [
        [
          "2026",
          "10",
          "01",
          "홍길동",
          "202301234",
          "컴퓨터공학부",
          "3",
          "20260112",
          "03",
          "02",
          "10",
          "03205052",
          "2",
          "505",
          "2",
          "1280000",
          "640000",
          "640000",
          "1",
          "01",
          "20260207",
          "1",
          "202305678",
          "1",
          "010-9999-8888",
          "110-123-456789",
          "secret@inu.ac.kr",
          "20010101",
        ],
      ],
    );

    const result = parseDormitoryPassBatchPayload(
      {
        basiYyTm: basiYyTmSsv,
        termAuth: makeSsv(["ErrorCode:int=0", "yn:string=1"]),
        passResult: passResultSsv,
        commonCodes: commonCodesSsv,
      },
      { fallbackYear: "2026", fallbackTerm: "10", checkedAt: "2026-02-05T10:00:00Z" },
    );

    expect(result.isTermOpen).toBe(true);
    expect(result.status).toBe("PASSED");
    expect(result.studentName).toBe("홍길동");
    expect(result.dormName).toBe("제2기숙사(BTL)");
    expect(result.roomTypeName).toBe("2인실");
    expect(result.stayPeriodName).toBe("1학기(정규)");
    expect(result.buildingName).toBe("B동");
    expect(result.roomNumber).toBe("505호");
    expect(result.bedNumber).toBe("2");
    expect(result.totalAmount).toBe(1280000);
    expect(result.firstAmount).toBe(640000);
    expect(result.secondAmount).toBe(640000);
    expect(result.isInstallment).toBe(true);
    expect(result.paymentStatusLabel).toBe("완납");
    expect(result.paidDate).toBe("2026-02-07");
    expect(result.canPrintBill).toBe(true);
    expect(result.roommateStudentId).toBe("202305678");
    expect(result.isRoommateMatched).toBe(true);

    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("010-9999-8888");
    expect(serialized).not.toContain("110-123-456789");
    expect(serialized).not.toContain("secret@inu.ac.kr");
    expect(serialized).not.toContain("20010101");
  });

  it("합격 조회 기간 외(yn != 1) 응답은 isTermOpen=false와 안내 문구를 반환한다", () => {
    const result = parseDormitoryPassBatchPayload(
      {
        basiYyTm: basiYyTmSsv,
        termAuth: makeSsv([
          "ErrorCode:int=0",
          "yn:string=합격자 조회 기간이 아닙니다. (2026-02-05 ~ 2026-02-10)",
        ]),
        passResult: "",
        commonCodes: "",
      },
      { fallbackYear: "2026", fallbackTerm: "40" },
    );

    expect(result.isTermOpen).toBe(false);
    expect(result.termNoticeMessage).toContain("합격자 조회 기간이 아닙니다");
    expect(result.baseYear).toBe("2026");
    expect(result.baseTerm).toBe("10");
    expect(result.requestedYear).toBe("2026");
    expect(result.requestedTerm).toBe("40");
  });

  it("불합격(02/04/06), 입사취소(03), 퇴사(05), 이름 누락(01), 빈 행을 정확히 분기한다", () => {
    const cases: Array<{ code: string; name: string; expected: string }> = [
      { code: "02", name: "홍길동", expected: "FAILED" },
      { code: "04", name: "홍길동", expected: "FAILED" },
      { code: "06", name: "홍길동", expected: "FAILED" },
      { code: "03", name: "홍길동", expected: "CANCELLED" },
      { code: "05", name: "홍길동", expected: "WITHDRAWN" },
      { code: "01", name: "", expected: "FAILED" },
    ];

    for (const c of cases) {
      const passResultSsv = makeSsv(
        ["ErrorCode:int=0"],
        "DS_DMTY101",
        ["dormPassGbn", "nm"],
        [[c.code, c.name]],
      );
      const res = parseDormitoryPassBatchPayload(
        {
          basiYyTm: basiYyTmSsv,
          termAuth: makeSsv(["ErrorCode:int=0", "yn:string=1"]),
          passResult: passResultSsv,
          commonCodes: "",
        },
        { fallbackYear: "2026", fallbackTerm: "10" },
      );
      expect(res.status).toBe(c.expected);
    }

    const emptyRes = parseDormitoryPassBatchPayload(
      {
        basiYyTm: basiYyTmSsv,
        termAuth: makeSsv(["ErrorCode:int=0", "yn:string=1"]),
        passResult: makeSsv(["ErrorCode:int=0"], "DS_DMTY101", ["dormPassGbn"], []),
        commonCodes: "",
      },
      { fallbackYear: "2026", fallbackTerm: "10" },
    );
    expect(emptyRes.status).toBe("NO_INFO");
  });

  it("DS_YY_TMGBN에 9999 같은 센티널 연도가 오면 fallbackYear로 폴백한다", () => {
    const sentinelBasiSsv = makeSsv(
      ["ErrorCode:int=0"],
      "DS_YY_TMGBN",
      ["yy", "detaTmGbn", "tmGbn"],
      [["9999", "02", "40"]],
    );
    const res = parseDormitoryPassBatchPayload(
      {
        basiYyTm: sentinelBasiSsv,
        termAuth: makeSsv(["ErrorCode:int=0", "yn:string=조회 기간이 아닙니다."]),
        passResult: "",
        commonCodes: "",
      },
      { fallbackYear: "2026", fallbackTerm: "40" },
    );

    expect(res.baseYear).toBe("2026");
    expect(res.year).toBe("2026");
    expect(res.baseTerm).toBe("40");
  });

  it("ERP ErrorCode != 0 응답 시 예외를 던진다", () => {
    const errorSsv = makeSsv(["ErrorCode:int=-1", "ErrorMsg:string=조회 권한이 없습니다."]);
    expect(() =>
      parseDormitoryPassBatchPayload(
        {
          basiYyTm: basiYyTmSsv,
          termAuth: makeSsv(["ErrorCode:int=0", "yn:string=1"]),
          passResult: errorSsv,
          commonCodes: "",
        },
        { fallbackYear: "2026", fallbackTerm: "10" },
      ),
    ).toThrow("조회 권한이 없습니다.");
  });
});
