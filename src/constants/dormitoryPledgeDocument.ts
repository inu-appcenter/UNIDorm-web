/**
 * 인천대학교 포털 ERP 입사서약서(dmsm0120_tab07.xfdl.js) 공식 원문.
 * findJoinPledgeData.do 응답(DS_DATA)에는 docCtnt 컬럼이 포함되지 않고
 * 포털 화면에 아래 1~12조 전문이 내장되어 표시된다.
 */
export const OFFICIAL_DORMITORY_PLEDGE_KO = [
  "상기 명 본인은 인천대학교 기숙사 입사를 함에 있어 다음과 같이 서약합니다.",
  "",
  "1. 본인은 기숙사 홈페이지에 있는 기숙사 생활수칙을 열람 및 숙지하였습니다.",
  "",
  "2. 본인은 기숙사에서의 공동생활과 면학 분위기 조성을 위하여 본교의 교육 방침과 기숙사 생활수칙을 철저히 준수하겠습니다.",
  "",
  "3. 기숙사 생활수칙 등 기숙사 제반규정을 위반하였을 경우 그에 따른 불이익은 본인이 감수하겠습니다.",
  "",
  "4. 본인은 고의 또는 과실로 인하여 기물파손이나 재산의 손실을 발생시켰을 경우, 기숙사 운영 규정에 따라 그 피해에 대해 복원 또는 변상하겠습니다.",
  "",
  "5. 본인은 기숙사에서 실시하는 모든 교육 활동(O․T, 소방대피훈련 등)에 적극적으로 참여하겠습니다.",
  "",
  "6. 본인은 안전한 공동생활을 위하여 화재 등 안전사고에 철저히 대비하고 유사 시 관계자의 지시에 따르겠습니다.",
  "",
  "7. 본인은 절대로 외부인 동반 출입, 이성의 동, 호실 출입을 하지 않겠으며, 기숙사 내에서 과도한 애정 행위, 소란행위 등을 하지 않겠습니다.",
  "",
  "8. 기숙사 공지사항을 숙지하지 못함으로 인한 모든 불이익에 대한 책임은 본인에게 있으며, 이의를 제기하지 않겠습니다.",
  "",
  "9. 기숙사 내 공용공간에 CCTV가 설치 및 녹화되고 있음을 확인합니다.",
  "",
  "10. CCTV 녹화분은 기숙사생들의 안전 및 생활지도 목적으로 생활원에서 열람 및 확인 하는 것에 동의하며, 귀사 확인용으로는 사용하지 않음을 확인 합니다.",
  "",
  "11. 본인 및 보호자 연락처, 생체정보, 출입개폐장치를 이용한 출입 기록을 수집하는 것에 대해 동의합니다.",
  "",
  "12. 감염병 예방을 위한 생활원의 방침을 따르며, 감염병 확산 방지를 위해 다음 사항에 대해 서약합니다.",
  "    * 기숙사 입사 전 결핵 검사를 받았으며, 이상 없음을 확인합니다.",
  "    * 결핵 등 감염병 확진 시 즉시 기숙사를 퇴사하여 귀가해야 함을 확인 합니다.",
  "    * 기숙사 퇴사 기간의 기숙사 사용료는 환불되지 않음을 확인 합니다.",
].join("\n");

export const OFFICIAL_DORMITORY_PLEDGE_EN = [
  "I, hereby pledge the following upon admission to the dormitory at Incheon National University:",
  "",
  "1. I have read and fully understood the dormitory regulations posted on the dormitory website.",
  "",
  "2. I will strictly comply with the university’s educational policies and dormitory regulations in order to contribute to a harmonious community life and academic atmosphere in the dormitory.",
  "",
  "3. I acknowledge and accept all disadvantages or penalties resulting from violations of dormitory regulations and related rules.",
  "",
  "4. In the event of damage to property or loss caused by my willful misconduct or negligence, I will restore or compensate for the damage in accordance with the dormitory's operating regulations.",
  "",
  "5. I will make sure to participate in all educational activities conducted by the dormitory, such as orientation sessions and fire evacuation drills.",
  "",
  "6. For the safety of communal living, I will thoroughly prepare for fire and other safety incidents, and will follow the instructions of the authorities in case of emergency.",
  "",
  "7. I will not bring in outsiders, allow entry of the opposite sex into my or others' rooms, or engage in excessive displays of affection or disruptive behavior in the dormitory.",
  "",
  "8. I take full responsibility for any disadvantages resulting from not being aware of dormitory announcements and will not raise any objections regarding them.",
  "",
  "9. I acknowledge that CCTV cameras are installed and recording in the shared areas of the dormitory.",
  "",
  "10. I consent to the dormitory office viewing and using the CCTV footage for the safety and supervision of residents, and understand that it will not be used to confirm return times.",
  "",
  "11. I agree to the collection of my and my guardian’s contact information, biometric data, and entry/exit records via access control systems.",
  "",
  "12. I will comply with the dormitory’s policies for infectious disease prevention and pledge the following for the safety of the dormitory community:",
  "",
  "    - I have had a tuberculosis test prior to check-in and confirm that no issues were found.",
  "",
  "    - I understand that if I am diagnosed with tuberculosis or another infectious disease, I must check out from the dormitory and move out immediately.",
  "",
  "    - I acknowledge that dormitory fees will not be refunded for the period after checking out due to infectious disease.",
].join("\n");

export interface ResolvedDormitoryPledgeDocument {
  content: string;
  source: "server" | "official_default";
}

/**
 * 서버 응답에 서약서 본문(docCtnt)이 있으면 우선 사용하고,
 * 없으면 포털 ERP(dmsm0120_tab07) 공식 원문(ko / non-ko 영문)을 반환합니다.
 */
export function resolveDormitoryPledgeDocument(
  serverDocumentContent?: string | null,
  language?: string,
): ResolvedDormitoryPledgeDocument {
  const trimmed = (serverDocumentContent || "").trim();
  if (trimmed) {
    return {
      content: trimmed,
      source: "server",
    };
  }

  const normalizedLang = (language || "ko").trim().toLowerCase();
  return {
    content: normalizedLang.startsWith("ko")
      ? OFFICIAL_DORMITORY_PLEDGE_KO
      : OFFICIAL_DORMITORY_PLEDGE_EN,
    source: "official_default",
  };
}
