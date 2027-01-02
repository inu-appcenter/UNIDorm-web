import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");

const STRICT_MODE = process.argv.includes("--strict");
const pagesDir = path.join(projectRoot, "src/pages");
const componentsDir = path.join(projectRoot, "src/components");
const inventoryPath = path.join(projectRoot, "docs/mixpanel-inventory.json");
const mixpanelDir = path.join(projectRoot, "src/utils/mixpanel");
const mixpanelFile = path.join(projectRoot, "src/utils/mixpanel.ts");
const pageMapFile = path.join(projectRoot, "src/utils/mixpanel/pageMap.ts");
const routerFile = path.join(projectRoot, "src/routes/Router.tsx");

const ALLOWED_ENGLISH_EVENTS = new Set();

// 기존 단위테스트 호환 유지를 위해 남겨둔 대체 완료 메서드
const DEPRECATED_LEGACY_METHODS = new Set([
  "dormitoryCardNonResidentHomeClicked",
  "dormitoryCardPageViewed",
  "myPageViewed",
  "pumEntryClick",
]);

const VALID_STATUSES = new Set([
  "tracked",
  "delegated",
  "not_applicable",
  "admin_excluded",
  "pending",
]);

function walkTsxFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__") continue;
      walkTsxFiles(full, out);
    } else if (entry.name.endsWith(".tsx")) {
      out.push(path.relative(projectRoot, full).replace(/\\/g, "/"));
    }
  }
  return out.sort();
}

function walkTsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__") continue;
      walkTsFiles(full, out);
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      out.push(full);
    }
  }
  return out;
}

function hasKorean(text) {
  return /[가-힣]/.test(text);
}

const ALLOWED_NON_KOREAN_PROP_KEYS = new Set(["$name", "OS"]);

const LEGACY_UNROUDED_PAGES = new Set([
  "src/pages/Chat/ChatListPage.tsx",
]);

function checkDirectApiOrBridge(content) {
  const hits = [];
  if (/from ["']@\/apis\//.test(content)) hits.push("@/apis");
  if (/\bappBridge\./.test(content)) hits.push("appBridge");
  if (/from ["']@\/apis\/mobileAgentBridge["']/.test(content)) hits.push("mobileAgentBridge");
  if (/\bwindow\.open\s*\(/.test(content)) hits.push("window.open");
  if (/\bnavigator\.(clipboard|share)/.test(content)) hits.push("navigator.clipboard/share");
  return hits;
}

function checkWriteApiCount(content) {
  const apiImports = [...content.matchAll(/import\s+\{([^}]+)\}\s+from\s+["']@\/apis\/[^"']+["']/g)];
  const writeKeywords = /(create|update|put|patch|delete|submit|report|block|unblock|cancel|accept|reject|leave|kick|transfer|upload|add|remove|like|unlike|complete|unlink)/i;
  const matched = [];
  for (const m of apiImports) {
    for (const part of m[1].split(",")) {
      const name = part.trim().split(/\s+as\s+/)[0].trim();
      if (name && writeKeywords.test(name)) matched.push(name);
    }
  }
  return matched;
}

function checkInteractivePatterns(content) {
  const hits = [];
  if (/\bonClick\s*=/.test(content)) hits.push("onClick");
  if (/\bonSubmit\s*=/.test(content)) hits.push("onSubmit");
  if (/\buseMutation\s*\(/.test(content)) hits.push("useMutation");
  if (/\bnavigate\s*\(/.test(content)) hits.push("navigate()");
  return hits;
}

function main() {
  const errors = [];
  const warnings = [];

  if (!fs.existsSync(inventoryPath)) {
    console.error(`[실패] 인벤토리 파일이 없습니다: ${inventoryPath}`);
    process.exit(1);
  }

  const inventory = JSON.parse(fs.readFileSync(inventoryPath, "utf8"));
  const entries = inventory.files || {};

  const actualPages = walkTsxFiles(pagesDir);
  const actualComponents = walkTsxFiles(componentsDir);
  const actualAll = [...actualPages, ...actualComponents].sort();
  const actualSet = new Set(actualAll);

  const counts = {
    tracked: 0,
    delegated: 0,
    not_applicable: 0,
    admin_excluded: 0,
    pending: 0,
  };

  console.log("====================================================");
  console.log(
    `[Mixpanel 전수 자가 검사] 페이지 ${actualPages.length}개 + 컴포넌트 ${actualComponents.length}개 (모드: ${STRICT_MODE ? "STRICT" : "일반"})`,
  );
  console.log("====================================================");

  // 1. 누락 파일 및 고아 항목 검사
  for (const relPath of actualAll) {
    if (!entries[relPath]) {
      errors.push(`[인벤토리 누락] ${relPath} 파일이 docs/mixpanel-inventory.json에 없습니다.`);
      continue;
    }
    const item = entries[relPath];
    if (!VALID_STATUSES.has(item.status)) {
      errors.push(`[잘못된 상태] ${relPath}: status="${item.status}"`);
      continue;
    }
    counts[item.status] += 1;

    const fullPath = path.join(projectRoot, relPath);
    const content = fs.readFileSync(fullPath, "utf8");

    if (item.status === "admin_excluded") {
      if (!relPath.startsWith("src/pages/Admin/")) {
        errors.push(`[admin_excluded 오남용] ${relPath}는 관리자 페이지가 아닙니다.`);
      }
      continue;
    }

    if (item.status === "pending") {
      if (STRICT_MODE) {
        errors.push(`[미점검(pending)] ${relPath}`);
      }
      continue;
    }

    if (item.status === "tracked") {
      const hasCall =
        /mixpanelTrack\.\w+/.test(content) ||
        /\btrackEvent\s*\(/.test(content) ||
        /\btrackPageView\s*\(/.test(content);
      if (!hasCall) {
        errors.push(
          `[tracked 허위 표기] ${relPath}에 mixpanelTrack/trackEvent/trackPageView 호출이 없습니다.`,
        );
      }
      if (!Array.isArray(item.events) || item.events.length === 0) {
        errors.push(`[events 누락] ${relPath}는 tracked 상태인데 events 목록이 비어 있습니다.`);
      } else {
        for (const method of item.events) {
          if (method === "trackPageView" || method === "trackEvent") continue;
          const methodRegex = new RegExp(`mixpanelTrack\\.${method}\\b`);
          if (!methodRegex.test(content)) {
            errors.push(
              `[메서드 불일치] ${relPath}에 기재된 mixpanelTrack.${method} 호출이 실제 파일에 없습니다.`,
            );
          }
        }
      }
    }

    if (item.status === "delegated") {
      if (!item.delegatedTo || !item.reason) {
        errors.push(`[delegated 정보 누락] ${relPath}에 delegatedTo와 reason이 모두 필요합니다.`);
      }
      if (!LEGACY_UNROUDED_PAGES.has(relPath)) {
        const directHits = checkDirectApiOrBridge(content);
        if (directHits.length > 0) {
          const msg = `[API/브릿지 직접 호출 미계측] ${relPath}는 ${directHits.join(", ")}를 직접 호출하므로 delegated로 넘길 수 없습니다. tracked로 전환하세요.`;
          if (STRICT_MODE) errors.push(msg);
          else warnings.push(msg);
        }
      }
    }

    if (item.status === "not_applicable") {
      if (!item.reason) {
        errors.push(`[not_applicable 사유 누락] ${relPath}에 reason이 필요합니다.`);
      }
      const directHits = checkDirectApiOrBridge(content);
      if (directHits.length > 0) {
        const msg = `[API/브릿지 직접 호출 오분류] ${relPath}는 ${directHits.join(", ")}를 직접 호출하므로 not_applicable로 둘 수 없습니다.`;
        if (STRICT_MODE) errors.push(msg);
        else warnings.push(msg);
      }
      const interactiveHits = checkInteractivePatterns(content);
      if (interactiveHits.length > 0 && !item.interactiveExceptionReason) {
        const msg = `[꼼수 방지 경고] ${relPath}는 not_applicable이지만 인터랙션(${interactiveHits.join(", ")})이 있습니다. 재검토하거나 interactiveExceptionReason을 명시하세요.`;
        if (STRICT_MODE) {
          errors.push(msg);
        } else {
          warnings.push(msg);
        }
      }
    }

    if (
      relPath.startsWith("src/pages/") &&
      !relPath.startsWith("src/pages/Admin/") &&
      !relPath.startsWith("src/pages/layouts/") &&
      !LEGACY_UNROUDED_PAGES.has(relPath)
    ) {
      const writeApis = checkWriteApiCount(content);
      const trackCallCount = (content.match(/mixpanelTrack\.\w+/g) || []).length;
      if (writeApis.length > 0 && trackCallCount < 2) {
        const msg = `[단일 이벤트 방치 경고] ${relPath}는 변경 API(${writeApis.join(", ")})를 호출하지만 mixpanelTrack 호출이 ${trackCallCount}건뿐입니다. 성공/실패/삭제 분기를 확인하세요.`;
        if (STRICT_MODE) errors.push(msg);
        else warnings.push(msg);
      }
    }
  }

  for (const relPath of Object.keys(entries)) {
    if (!actualSet.has(relPath)) {
      errors.push(`[삭제된 파일 잔존] ${relPath}가 디스크에 없습니다. 인벤토리에서 정리하세요.`);
    }
  }

  // 2. pageMap.ts 한국어 페이지명 & 라우트 매핑 검사
  const pageMapContent = fs.readFileSync(pageMapFile, "utf8");
  const routerContent = fs.readFileSync(routerFile, "utf8");
  const registeredPatterns = new Set();
  for (const m of pageMapContent.matchAll(/(?:buildExactRule\(\s*|pattern:\s*)["']([^"']+)["']/g)) {
    registeredPatterns.add(m[1]);
  }
  const routeCheckHints = [
    "/",
    "/home",
    "/roommate",
    "/roommate/my",
    "/roommate/list",
    "/roommate/list/:boardId",
    "/roommate/filter",
    "/roommate/checklist",
    "/roommate/add",
    "/roommate/find/settings",
    "/groupPurchase",
    "/groupPurchase/:boardId",
    "/groupPurchase/write",
    "/groupPurchase/keywordSetting",
    "/chat",
    "/chat/open/create",
    "/chat/open/:id/edit",
    "/chat/blocked",
    "/chat/:chatType/:id",
    "/chat/:chatType/:id/members",
    "/chat/:chatType/:id/notifications",
    "/announcements",
    "/announcements/:boardId",
    "/announcements/write",
    "/tips",
    "/tips/:boardId",
    "/tips/write",
    "/complain",
    "/complain/:complainId",
    "/complain/write",
    "/form",
    "/form/:formId",
    "/notification",
    "/calendar",
    "/login",
    "/login/freshman",
    "/login/freshman/signup",
    "/logout",
    "/onboarding",
    "/agreement",
    "/mypage",
    "/mypage/portal",
    "/myinfoedit",
    "/myinfoedit/freshman-migration",
    "/notification-setting",
    "/myposts",
    "/liked",
    "/settings",
    "/settings/logs",
    "/dormitory/info",
    "/dormitory/card",
    "/dormitory/pass",
    "/dormitory/guide",
    "/dormitory/viewer",
  ];
  for (const pattern of routeCheckHints) {
    if (!registeredPatterns.has(pattern)) {
      errors.push(`[pageMap 누락] ${pattern} 경로가 src/utils/mixpanel/pageMap.ts에 없습니다.`);
    }
  }
  if (!/routePattern|buildExactRule/.test(pageMapContent) || !routerContent.includes("createBrowserRouter")) {
    errors.push("[pageMap 구조 오류] pageMap.ts 또는 Router.tsx 확인 실패");
  }

  // 3. 한국어 이벤트명 검사 (src/utils/mixpanel.ts + src/utils/mixpanel/*.ts)
  const mixpanelSourceFiles = [mixpanelFile, ...walkTsFiles(mixpanelDir)];
  const definedMethods = new Set();
  for (const file of mixpanelSourceFiles) {
    const content = fs.readFileSync(file, "utf8");
    for (const m of content.matchAll(/trackEvent\(\s*["']([^"']+)["']/g)) {
      const eventName = m[1];
      if (!hasKorean(eventName) && !ALLOWED_ENGLISH_EVENTS.has(eventName)) {
        errors.push(
          `[영문 이벤트명 발견] ${path.relative(projectRoot, file)}: "${eventName}" (한국어로 작성해야 합니다)`,
        );
      }
    }
    if (path.basename(file) === "pageMap.ts") continue;
    for (const m of content.matchAll(/^\s{2,4}([a-zA-Z0-9_]+)\s*:\s*\(/gm)) {
      definedMethods.add(m[1]);
    }
  }

  // 3-2. identifyUser 프로퍼티 키 한국어 검사 (src/stores/useUserStore.ts)
  const userStoreFile = path.join(projectRoot, "src/stores/useUserStore.ts");
  if (fs.existsSync(userStoreFile)) {
    const userStoreContent = fs.readFileSync(userStoreFile, "utf8");
    for (const block of userStoreContent.matchAll(/identifyUser\([^,]+,\s*\{([\s\S]*?)\}\s*\)/g)) {
      for (const line of block[1].split("\n")) {
        const keyMatch = line.match(/^\s*([$A-Za-z0-9_가-힣]+)\s*:/);
        if (!keyMatch) continue;
        const key = keyMatch[1];
        if (!hasKorean(key) && !ALLOWED_NON_KOREAN_PROP_KEYS.has(key)) {
          errors.push(
            `[영문 사용자 속성 발견] src/stores/useUserStore.ts: "${key}" (한국어로 작성해야 합니다)`,
          );
        }
      }
    }
  }

  // 4. Dead Method 검사
  const allSrcFiles = walkTsFiles(path.join(projectRoot, "src")).filter(
    (f) => f !== mixpanelFile && !f.startsWith(mixpanelDir),
  );
  const allSrcText = allSrcFiles.map((f) => fs.readFileSync(f, "utf8")).join("\n");
  const unusedMethods = [];
  for (const method of [...definedMethods].sort()) {
    if (DEPRECATED_LEGACY_METHODS.has(method)) continue;
    const callRegex = new RegExp(`mixpanelTrack\\.${method}\\b`);
    if (!callRegex.test(allSrcText)) {
      unusedMethods.push(method);
    }
  }

  console.log(
    `상태 집계: tracked=${counts.tracked}, delegated=${counts.delegated}, not_applicable=${counts.not_applicable}, admin_excluded=${counts.admin_excluded}, pending=${counts.pending}`,
  );
  console.log(`라우트 매핑: ${registeredPatterns.size}개 등록`);
  console.log(
    `mixpanelTrack 메서드: 총 ${definedMethods.size}개 / 미사용(Dead) ${unusedMethods.length}개`,
  );
  if (unusedMethods.length > 0) {
    const msg = `[미사용 메서드] ${unusedMethods.join(", ")}`;
    if (STRICT_MODE) {
      errors.push(msg);
    } else {
      warnings.push(msg);
    }
  }

  if (warnings.length > 0) {
    console.log(`\n경고 (${warnings.length}건):`);
    warnings.slice(0, 20).forEach((w) => console.warn(`  ${w}`));
    if (warnings.length > 20) console.warn(`  ... 외 ${warnings.length - 20}건`);
  }

  if (errors.length > 0) {
    console.error(`\n[검증 실패] 오류 ${errors.length}건:`);
    errors.slice(0, 40).forEach((e) => console.error(`  ${e}`));
    if (errors.length > 40) console.error(`  ... 외 ${errors.length - 40}건`);
    process.exit(1);
  }

  console.log("\n[검증 통과] 인벤토리·라우트 매핑·한국어 이벤트명 규칙을 모두 만족합니다.");
}

main();
