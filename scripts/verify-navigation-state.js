import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const srcDir = path.join(projectRoot, "src");

/**
 * 이미 URL 쿼리/경로 파라미터 또는 API 재조회 폴백이 갖춰진 기존 레거시 사용처 허용 목록.
 * 신규 파일 추가 또는 기존 허용 건수 초과 시 검증이 실패한다.
 * 파일을 정리해 건수가 줄어들면 이 목록에서도 함께 축소/제거한다.
 */
const LEGACY_ALLOWLIST = {
  // 작성/수정 페이지 (URL ?id= + API 재조회 폴백 있음)
  "src/pages/Admin/AnnounceWritePage.tsx": 1,
  "src/pages/Admin/ComplainAnswerWritePage.tsx": 1,
  "src/pages/Admin/FormCreatePage.tsx": 1,
  "src/pages/Announcement/AnnounceDetailPage.tsx": 1,
  "src/pages/Complain/ComplainDetailPage.tsx": 2,
  "src/pages/Complain/ComplainWritePage.tsx": 1,
  "src/pages/Form/FormDetailPage.tsx": 2,
  "src/pages/GroupPurchase/GroupPurchaseWritePage.tsx": 1,
  "src/pages/Tip/TipDetailPage.tsx": 1,
  "src/pages/Tip/TipWritePage.tsx": 1,
  "src/components/form/FormCard.tsx": 1,
  "src/components/home/HomeFormCard.tsx": 1,

  // 룸메이트 (URL 쿼리/경로 폴백 있음)
  "src/pages/RoomMate/RoomMateBoardDetailPage.tsx": 1,
  "src/pages/RoomMate/RoomMateChecklistPage.tsx": 2,
  "src/pages/RoomMate/RoomMatePage.tsx": 1,
  "src/components/roommate/RoomMateBottomBar.tsx": 1,

  // 채팅 (API 재조회 폴백 있음, 초기 렌더링 힌트 전달)
  "src/pages/Chat/ChatListPage.tsx": 1,
  "src/pages/Chat/ChatMembersPage.tsx": 7,
  "src/pages/Chat/ChattingPage.tsx": 25,
  "src/pages/Chat/OpenChatCreatePage.tsx": 2,
  "src/pages/Chat/OpenChatEditPage.tsx": 2,
  "src/pages/Chat/openChatPage.tsx": 3,
};

const EXCLUDED_FILES = new Set([
  "src/routes/Router.tsx",
  "src/utils/roommateRoute.ts",
]);

function walkSourceFiles(dir, out = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__" || entry.name === "node_modules") {
        continue;
      }
      walkSourceFiles(fullPath, out);
      continue;
    }
    if (!/\.(ts|tsx)$/.test(entry.name)) continue;
    if (/\.test\.(ts|tsx)$/.test(entry.name)) continue;
    out.push(fullPath);
  }
  return out;
}

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, " "))
    .replace(/\/\/[^\n]*/g, (match) => " ".repeat(match.length));
}

function getLineNumber(source, index) {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (source.charCodeAt(i) === 10) line++;
  }
  return line;
}

function findMatchingParenEnd(source, openParenIndex) {
  let depth = 0;
  let inString = null;
  for (let i = openParenIndex; i < source.length; i++) {
    const ch = source[i];
    const prev = source[i - 1];
    if (inString) {
      if (ch === inString && prev !== "\\") {
        inString = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      inString = ch;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function scanFile(filePath) {
  const relPath = path.relative(projectRoot, filePath).replace(/\\/g, "/");
  if (EXCLUDED_FILES.has(relPath)) return [];

  const raw = fs.readFileSync(filePath, "utf8");
  const clean = stripComments(raw);
  const findings = [];

  // 1. location.state 직접 참조
  const locStateRegex = /\blocation\.state\b/g;
  let match;
  while ((match = locStateRegex.exec(clean)) !== null) {
    findings.push({
      file: relPath,
      line: getLineNumber(clean, match.index),
      kind: "location.state",
    });
  }

  // 2. navigate(..., { state: ... }) 호출 (isTabNavigation 전용 제외)
  const navRegex = /\bnavigate\s*\(/g;
  while ((match = navRegex.exec(clean)) !== null) {
    const openParenIdx = clean.indexOf("(", match.index);
    const closeParenIdx = findMatchingParenEnd(clean, openParenIdx);
    if (closeParenIdx === -1) continue;

    const callBody = clean.slice(openParenIdx, closeParenIdx + 1);
    if (!/\bstate\s*:/.test(callBody)) continue;

    // 탭 이동 전용 플래그만 담는 경우 허용
    const isTabOnly =
      /\bstate\s*:\s*\{\s*isTabNavigation\s*:\s*true\s*,?\s*\}/.test(callBody);
    if (isTabOnly) continue;

    findings.push({
      file: relPath,
      line: getLineNumber(clean, match.index),
      kind: "navigate-state",
    });
  }

  // 3. 멀티 웹뷰 간 격리되는 sessionStorage('roommateSearchFilters') 재발 차단
  const legacySessionRegex =
    /\bsessionStorage\.(?:getItem|setItem|removeItem)\s*\(\s*["'`]roommateSearchFilters["'`]/g;
  while ((match = legacySessionRegex.exec(clean)) !== null) {
    findings.push({
      file: relPath,
      line: getLineNumber(clean, match.index),
      kind: "sessionStorage-filter",
    });
  }

  return findings;
}

const files = walkSourceFiles(srcDir);
const byFile = new Map();

for (const filePath of files) {
  const findings = scanFile(filePath);
  if (findings.length > 0) {
    byFile.set(findings[0].file, findings);
  }
}

let errors = 0;
const shrinkSuggestions = [];

console.log("====================================================");
console.log("[멀티 웹뷰 내비게이션 검사] location.state / navigate state");
console.log("====================================================");

for (const [file, findings] of [...byFile.entries()].sort()) {
  const allowed = LEGACY_ALLOWLIST[file] ?? 0;
  if (findings.length > allowed) {
    errors++;
    const lineList = findings
      .map((item) => `L${item.line}(${item.kind})`)
      .join(", ");
    console.error(
      `[위반] ${file}: ${findings.length}건 발견 (허용 ${allowed}건) -> ${lineList}`,
    );
  } else if (findings.length < allowed) {
    shrinkSuggestions.push(
      `  - ${file}: 허용 ${allowed}건 -> 실제 ${findings.length}건`,
    );
  }
}

for (const [file, allowed] of Object.entries(LEGACY_ALLOWLIST)) {
  if (!byFile.has(file) && allowed > 0) {
    shrinkSuggestions.push(`  - ${file}: 허용 ${allowed}건 -> 실제 0건 (제거 가능)`);
  }
}

if (shrinkSuggestions.length > 0) {
  console.log("\n[안내] allowlist 축소 가능 항목:");
  shrinkSuggestions.forEach((line) => console.log(line));
}

console.log(`\n총 ${files.length}개 파일 검사 완료`);
if (errors > 0) {
  console.error(
    `\n[실패] ${errors}개 파일에서 허용 범위를 초과한 location.state/navigate state 사용이 발견되었습니다.`,
  );
  console.error(
    "앱 멀티 웹뷰 환경에서는 새 웹뷰 전환 시 location.state가 유실됩니다. URL 쿼리(?id=...) 또는 broadcastSync 스토어를 사용하세요.",
  );
  process.exit(1);
}

console.log("[통과] 신규 location.state / navigate state 위반이 없습니다.");
process.exit(0);
