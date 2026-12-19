# 유니돔 한국어학당 학생 지원 REST API 명세서

- **기준 문서**: 한국어학당 학생 지원 PRD / 기능명세서(`KA-01` ~ `KA-29`)
- **대상**: 백엔드(`UNIDorm-Server`) 및 프론트엔드(`UNIDorm-web`, `unidorm-app`)
- **인증 방식**: JWT Bearer (`Authorization: Bearer <accessToken>`)

---

## 1. 공통 규약 및 도메인 불변식

### 1.1 식별자 및 문자열 보존
- `personalNumber`(국제지원과 부여 번호 = 로그인 아이디)는 **반드시 `string` (`VARCHAR`)** 으로 저장·송수신합니다.
- 앞자리 `0` 포함 번호(예: `"00202612"`)가 숫자 변환으로 손실되지 않아야 하며, 검색·중복 검사·로그인 시 문자열 원문 그대로 비교합니다.
- `personalNumber`는 등록 이후 중복 생성을 허용하지 않습니다 (`409 DUPLICATE_PERSONAL_NUMBER`).

### 1.2 시간대 및 사생증 만료 기준 (`Asia/Seoul`)
- 모든 날짜·일시 판정 기준 시간대는 **한국 표준시(`Asia/Seoul`, UTC+9)** 입니다.
- 입사 시작일(`checkInDate`) 및 입사 종료일(`checkOutDate`)은 `YYYY-MM-DD` 형식을 사용합니다.
- **유효 기간 경계**: 입사 종료일 **당일 `23:59:59.999` KST까지 유효(`ACTIVE`)** 이며, **다음 날 `00:00:00` KST부터 이용 종료(`EXPIRED`)** 로 판정합니다.
  - 예: `checkOutDate = "2026-06-20"` → `2026-06-20 23:59:59`까지 유효, `2026-06-21 00:00:00`부터 종료.
- 관리자가 입사 상태를 퇴사(`WITHDRAWN`)로 변경한 경우, 입사 기간과 무관하게 즉시 이용 종료로 판정합니다.

### 1.3 계정 영속성 및 재입사
- 퇴사 처리(`WITHDRAWN`) 또는 입사 기간 종료(`EXPIRED`) 이후에도 **계정 자체는 유지**되며 로그인 및 일반 서비스(공지사항, 비입사자 기준 민원/커뮤니티) 이용이 가능합니다.
- 재입사 시 새 계정을 생성하지 않고 기존 계정의 `dormitoryType`, `roomNumber`, `checkInDate`, `checkOutDate`, `residencyStatus`를 갱신하며, 과거 입사서약서 제출 이력은 삭제하지 않고 보존합니다.

### 1.4 비밀번호 정책
- 학생이 직접 설정하는 비밀번호는 **12자 이상 64자 이하**이며, 영문·숫자·특수문자 등 특정 문자 조합을 강제하지 않습니다.
- 서버는 비밀번호를 단방향 해시로 저장하며, 어떤 API에서도 기존 비밀번호 원문을 반환하지 않습니다.
- 관리자 계정 생성(`POST /admin/korean-academy/students`) 또는 비밀번호 재발급(`POST /admin/korean-academy/students/:studentId/reset-password`) 시 서버가 안전한 난수 임시 비밀번호를 생성해 **해당 응답 1회에 한해 평문으로 반환**하고, 계정을 `mustChangePassword = true` 상태로 설정합니다.
- 임시 비밀번호 재발급 확정 즉시 이전 비밀번호는 인증에 사용할 수 없어야 합니다.

### 1.5 입사서약서 스냅샷 및 중복 제출 방지
- 학생이 서약서를 제출하면 서버는 제출 시점의 **서약서 제목(`titleSnapshot`), 공식 본문(`contentSnapshot`), 제출 학생 배정 정보(`studentName`, `personalNumber`, `dormitoryType`, `roomNumber`)** 를 제출 레코드에 함께 저장합니다. 이후 관리자가 서약서 설정을 수정해도 기제출 학생의 상세 내역 원문은 변조되지 않습니다.
- `(pledgeId, userId)` 유니크 제약을 통해 동일 학생의 동일 서약서 중복 제출을 방지합니다. 이미 제출된 상태에서 재요청이 오면 `409 ALREADY_SUBMITTED`와 기존 `submissionId`, `submittedAt`을 반환합니다.
- 네트워크 중단 후 클라이언트가 `Idempotency-Key` 헤더를 포함해 재시도하거나 상태를 재조회할 때 중복 레코드가 생성되지 않도록 처리합니다.

### 1.6 공통 에러 응답 포맷
클라이언트가 인증 실패·입력 검증 오류·네트워크/서버 장애를 명확히 구분할 수 있도록 아래 JSON 포맷을 사용합니다.

```json
{
  "code": "ERROR_CODE",
  "message": "사용자에게 안내할 한국어 메시지",
  "fieldErrors": {
    "fieldName": "항목별 상세 오류 메시지"
  }
}
```

| HTTP Status | `code` | 설명 |
| :--- | :--- | :--- |
| `400` | `INVALID_INPUT` | 필수 항목 누락, 길이/형식 위반 |
| `400` | `INVALID_DATE_RANGE` | 시작일이 종료일보다 늦음 |
| `400` | `INVALID_PASSWORD_POLICY` | 비밀번호 12~64자 범위 위반 |
| `400` | `PASSWORD_MISMATCH` | 새 비밀번호와 확인 값 불일치 |
| `401` | `INVALID_CREDENTIALS` | 로그인 아이디 또는 비밀번호 불일치 |
| `401` | `INVALID_CURRENT_PASSWORD` | 비밀번호 변경 시 현재 비밀번호 불일치 |
| `403` | `FORBIDDEN` | 권한 없음 (일반/서포터즈의 관리자 API 접근, 타인 서약서 상세 조회 등) |
| `403` | `PASSWORD_CHANGE_REQUIRED` | 초기 비밀번호 미변경 상태에서 일반 보호 API 호출 시 |
| `403` | `NOT_PLEDGE_TARGET` | 서약서 제출 대상(한국어학당 해당 학기 입사자)이 아님 |
| `403` | `OUT_OF_PLEDGE_PERIOD` | 서약서 제출 기간 외 요청 |
| `404` | `NOT_FOUND` | 학생, 서약서, 제출 내역 리소스 없음 |
| `409` | `DUPLICATE_PERSONAL_NUMBER` | 이미 등록된 개인번호 |
| `409` | `ALREADY_SUBMITTED` | 이미 제출 완료된 서약서 |

---

## 2. 인증 및 비밀번호 API (`KA-01`, `KA-02`, `KA-04`)

### 2.1 공통 로그인 (확장 — A안)
- **Method / Path**: `POST /users`
- **권한**: 비인증
- **처리 기준**:
  - 서버가 `studentNumber`(한국어학당의 경우 `personalNumber`)로 계정 유형을 자동 판별합니다.
  - 한국어학당 등록 계정이면 **학교 포털 인증을 호출하지 않고** 유니돔 자체 DB의 해시 비밀번호로 인증합니다.
- **Request Body**:
```json
{
  "studentNumber": "00202612",
  "password": "initialTempPassword"
}
```
- **Response `200 OK`**:
```json
{
  "accessToken": "eyJhbGciOi...",
  "refreshToken": "eyJhbGciOi...",
  "role": "ROLE_USER",
  "accountType": "KOREAN_ACADEMY",
  "mustChangePassword": true
}
```
  - `accountType`: `"PORTAL" | "FRESHMAN" | "KOREAN_ACADEMY"`
  - `mustChangePassword`: `true`인 경우 클라이언트는 `/password/setup`(`KA-02`)으로 이동시키며 변경 완료 전까지 일반 서비스 진입을 차단합니다.
- **Error**: `401 INVALID_CREDENTIALS`, `400 INVALID_INPUT`

### 2.2 최초 / 초기화 후 비밀번호 설정 (`KA-02`)
- **Method / Path**: `POST /users/password/initial`
- **권한**: 인증된 사용자 (`mustChangePassword === true`)
- **Request Body**:
```json
{
  "newPassword": "my-new-password-1234",
  "confirmPassword": "my-new-password-1234"
}
```
- **Response `200 OK`**:
```json
{
  "mustChangePassword": false,
  "updatedAt": "2026-12-19T10:30:00+09:00"
}
```
- **Error**: `400 INVALID_PASSWORD_POLICY`, `400 PASSWORD_MISMATCH`

### 2.3 로그인 후 비밀번호 변경 (`KA-04`)
- **Method / Path**: `PUT /users/password`
- **권한**: 인증된 사용자
- **Request Body**:
```json
{
  "currentPassword": "current-password-1234",
  "newPassword": "next-password-5678",
  "confirmPassword": "next-password-5678"
}
```
- **Response `200 OK`**:
```json
{
  "updatedAt": "2026-12-19T10:35:00+09:00"
}
```
- **Error**: `401 INVALID_CURRENT_PASSWORD` (`fieldErrors.currentPassword`), `400 INVALID_PASSWORD_POLICY`, `400 PASSWORD_MISMATCH`

---

## 3. 내 계정 및 모바일 사생증 API (`KA-03`, `KA-05`, `KA-06` ~ `KA-09`, `KA-18`)

### 3.1 내 회원 정보 조회 (확장)
- **Method / Path**: `GET /users`
- **권한**: 인증된 사용자
- **Response `200 OK`**:
```json
{
  "id": 1024,
  "name": "김유니",
  "nickname": "유니짱",
  "studentNumber": "00202612",
  "dormType": "1기숙사",
  "college": "",
  "reportedCount": 0,
  "hasTimeTableImage": false,
  "hasUnreadNotifications": false,
  "termsAgreed": true,
  "privacyAgreed": true,
  "roommateCheckList": false,
  "accountType": "KOREAN_ACADEMY",
  "mustChangePassword": false
}
```
  - `name`: 관리자가 등록한 실명(한국어학당 계정은 읽기 전용).
  - `nickname`: 학생이 수정 가능한 표시용 닉네임(미설정 시 `name` 또는 빈 문자열).

### 3.2 한국어학당 내 프로필 수정 (`KA-05`)
- **Method / Path**: `PUT /users/korean-academy/profile`
- **권한**: 한국어학당 계정 사용자 (`accountType === "KOREAN_ACADEMY"`)
- **처리 기준**:
  - `nickname`만 수정 허용. `personalNumber`, `name`, `dormType`, `roomNumber`, 입사 기간은 이 엔드포인트에서 수정할 수 없으며, 단과대 선택을 요구하지 않습니다.
  - 프로필 이미지는 기존 `PUT /users/image` 엔드포인트를 공통 사용합니다.
- **Request Body**:
```json
{
  "nickname": "유니짱"
}
```
- **Response `200 OK`**:
```json
{
  "id": 1024,
  "name": "김유니",
  "nickname": "유니짱",
  "studentNumber": "00202612",
  "dormType": "1기숙사",
  "accountType": "KOREAN_ACADEMY"
}
```
- **Error**: `400 INVALID_INPUT` (`fieldErrors.nickname`), `403 FORBIDDEN`

### 3.3 한국어학당 본인 모바일 사생증 및 입사 정보 조회 (`KA-06` ~ `KA-09`, `KA-18`)
- **Method / Path**: `GET /korean-academy/me/dormitory-card`
- **권한**: 한국어학당 계정 사용자
- **처리 기준**:
  - 웹과 앱에서 동일하게 호출 가능하며 학교 포털 연동 없이 서버 DB의 관리자 등록 정보를 반환합니다.
  - 클라이언트는 화면 재진입·앱 복귀 시 자동 호출하지 않고, 최초 진입 또는 학생의 수동 `새로고침` 클릭 시에만 호출합니다.
- **Response `200 OK`**:
```json
{
  "personalNumber": "00202612",
  "name": "김유니",
  "dormitoryType": "1기숙사",
  "roomNumber": "301호",
  "checkInDate": "2026-02-20",
  "checkOutDate": "2026-06-20",
  "department": "한국어학당",
  "residencyStatus": "ACTIVE",
  "terminationReason": null,
  "serverFetchedAt": "2026-12-19T10:40:00+09:00"
}
```
  - `department`: 등록되지 않은 경우 `null` 또는 생략(UI에서 비노출).
  - `residencyStatus`: `"ACTIVE"` (입사 중 & 유효 기간), `"WITHDRAWN"` (관리자 퇴사 처리), `"EXPIRED"` (KST 기준 `checkOutDate` 다음 날 `00:00` 경과).
  - `terminationReason`: `"WITHDRAWN" | "PERIOD_EXPIRED" | null`

---

## 4. 학생용 입사서약서 API (`KA-10` ~ `KA-17`)

### 4.1 현재 학기 입사서약서 안내 및 작성 가능 상태 조회 (`KA-10` ~ `KA-13`, `KA-17`)
- **Method / Path**: `GET /korean-academy/me/pledges/current`
- **권한**: 한국어학당 계정 사용자
- **Response `200 OK`**:
```json
{
  "pledgeId": 15,
  "year": 2026,
  "semester": 1,
  "semesterLabel": "2026년 1학기",
  "title": "2026년 1학기 한국어학당 기숙사 입사서약서",
  "content": "생활원 관리자가 등록한 공식 서약서 원문...",
  "startDate": "2026-02-20",
  "endDate": "2026-03-01",
  "availability": "WRITABLE",
  "student": {
    "name": "김유니",
    "personalNumber": "00202612",
    "dormitoryType": "1기숙사",
    "roomNumber": "301호"
  },
  "submission": null
}
```
  - `availability` 값 정의:
    - `"WRITABLE"`: 미제출이며 제출 기간 내이고 제출 대상임 (`content` 필수 포함)
    - `"ALREADY_SUBMITTED"`: 이미 제출 완료 (`submission: { submissionId, submittedAt }` 포함)
    - `"OUT_OF_PERIOD"`: 제출 기간 외
    - `"NOT_REGISTERED"`: 해당 학기 서약서 본문 미등록
    - `"NOT_TARGET"`: 해당 학기 입사 기간과 연결된 제출 대상이 아님

### 4.2 입사서약서 동의 및 제출 (`KA-13`, `KA-14`, `KA-17`)
- **Method / Path**: `POST /korean-academy/me/pledges/:pledgeId/submissions`
- **Headers**: `Idempotency-Key: <uuid>` (권장)
- **Request Body**:
```json
{
  "agreed": true
}
```
- **Response `201 Created`** (또는 동일 멱등 키 재요청 시 `200 OK`):
```json
{
  "submissionId": 402,
  "pledgeId": 15,
  "pledgeTitle": "2026년 1학기 한국어학당 기숙사 입사서약서",
  "submittedAt": "2026-12-19T10:42:11+09:00"
}
```
- **Error**: `400 INVALID_INPUT` (`agreed !== true`), `403 NOT_TARGET`, `403 OUT_OF_PLEDGE_PERIOD`, `404 NOT_FOUND`, `409 ALREADY_SUBMITTED`

### 4.3 본인 서약서 제출 내역 목록 조회 (`KA-15`)
- **Method / Path**: `GET /korean-academy/me/pledges/submissions`
- **Response `200 OK`**:
```json
{
  "items": [
    {
      "submissionId": 402,
      "pledgeId": 15,
      "semesterLabel": "2026년 1학기",
      "pledgeTitle": "2026년 1학기 한국어학당 기숙사 입사서약서",
      "status": "SUBMITTED",
      "submittedAt": "2026-12-19T10:42:11+09:00",
      "canWrite": false
    },
    {
      "submissionId": null,
      "pledgeId": 18,
      "semesterLabel": "2026년 2학기",
      "pledgeTitle": "2026년 2학기 한국어학당 기숙사 입사서약서",
      "status": "NOT_SUBMITTED",
      "submittedAt": null,
      "canWrite": true
    }
  ]
}
```

### 4.4 본인 서약서 제출 내역 상세 조회 (`KA-16`)
- **Method / Path**: `GET /korean-academy/me/pledges/submissions/:submissionId`
- **권한**: 제출 기록 소유자 본인만 허용 (타인 기록 요청 시 `403 FORBIDDEN`)
- **Response `200 OK`**:
```json
{
  "submissionId": 402,
  "pledgeId": 15,
  "semesterLabel": "2026년 1학기",
  "pledgeTitle": "2026년 1학기 한국어학당 기숙사 입사서약서",
  "contentSnapshot": "제출 시점에 보존된 공식 서약서 원문...",
  "agreed": true,
  "submittedAt": "2026-12-19T10:42:11+09:00",
  "student": {
    "name": "김유니",
    "personalNumber": "00202612",
    "dormitoryType": "1기숙사",
    "roomNumber": "301호"
  }
}
```

---

## 5. 생활원 관리자 — 한국어학당 학생 관리 API (`KA-20` ~ `KA-27`)

> 모든 `/admin/korean-academy/*` 엔드포인트는 생활원 관리자 권한(`ROLE_ADMIN`, `ROLE_DORM_MANAGER`, `ROLE_DORM_LIFE_MANAGER`, `ROLE_DORM_ROOMMATE_MANAGER`)만 허용하며, 서포터즈(`ROLE_DORM_SUPPORTERS`) 및 일반 학생 요청은 `403 FORBIDDEN`을 반환합니다.

### 5.1 학생 목록 조회 및 검색 (`KA-21`)
- **Method / Path**: `GET /admin/korean-academy/students`
- **Query**: `?keyword=<이름 또는 개인번호>&status=<ALL|ACTIVE|WITHDRAWN|EXPIRED>&page=0&size=20`
- **Response `200 OK`**:
```json
{
  "items": [
    {
      "studentId": 1024,
      "personalNumber": "00202612",
      "name": "김유니",
      "dormitoryType": "1기숙사",
      "roomNumber": "301호",
      "checkInDate": "2026-02-20",
      "checkOutDate": "2026-06-20",
      "residencyStatus": "ACTIVE"
    }
  ],
  "totalCount": 1,
  "page": 0,
  "size": 20
}
```

### 5.2 학생 계정 등록 (`KA-22`, `KA-23`)
- **Method / Path**: `POST /admin/korean-academy/students`
- **Request Body**:
```json
{
  "personalNumber": "00202613",
  "name": "이유니",
  "dormitoryType": "1기숙사",
  "roomNumber": "302호",
  "checkInDate": "2026-02-20",
  "checkOutDate": "2026-06-20",
  "department": "한국어학당",
  "gender": "여",
  "nationality": "베트남",
  "phoneNumber": "010-1234-5678"
}
```
  - 필수: `personalNumber`, `name`, `dormitoryType`, `roomNumber`, `checkInDate`, `checkOutDate` (`checkInDate <= checkOutDate`)
  - 선택: `department`, `gender`, `nationality`, `phoneNumber` (`null` 또는 빈 문자열 허용)
- **Response `201 Created`**:
```json
{
  "student": {
    "studentId": 1025,
    "personalNumber": "00202613",
    "name": "이유니",
    "dormitoryType": "1기숙사",
    "roomNumber": "302호",
    "checkInDate": "2026-02-20",
    "checkOutDate": "2026-06-20",
    "department": "한국어학당",
    "gender": "여",
    "nationality": "베트남",
    "phoneNumber": "010-1234-5678",
    "residencyStatus": "ACTIVE",
    "mustChangePassword": true
  },
  "temporaryPassword": "Un!4827q"
}
```
- **Error**: `400 INVALID_INPUT`, `400 INVALID_DATE_RANGE`, `409 DUPLICATE_PERSONAL_NUMBER` (`fieldErrors.personalNumber`)

### 5.3 학생 상세 조회 (`KA-24`)
- **Method / Path**: `GET /admin/korean-academy/students/:studentId`
- **Response `200 OK`**: 비밀번호 원문 없이 `student` 객체 전체 반환.

### 5.4 학생 정보 수정 및 퇴사·재입사 관리 (`KA-24`, `KA-25`)
- **Method / Path**: `PUT /admin/korean-academy/students/:studentId`
- **Request Body**:
```json
{
  "name": "이유니",
  "dormitoryType": "2기숙사",
  "roomNumber": "405호",
  "checkInDate": "2026-09-01",
  "checkOutDate": "2026-12-20",
  "residencyStatus": "ACTIVE",
  "department": "한국어학당",
  "gender": "여",
  "nationality": "베트남",
  "phoneNumber": "010-1234-5678"
}
```
  - `residencyStatus`: `"ACTIVE"` (입사 / 재입사) 또는 `"WITHDRAWN"` (퇴사).
- **Response `200 OK`**: 갱신된 `student` 객체 반환 (과거 서약서 제출 기록은 보존).
- **Error**: `400 INVALID_INPUT`, `400 INVALID_DATE_RANGE`, `404 NOT_FOUND`

### 5.5 기존 비밀번호 무효화 및 임시 비밀번호 재발급 (`KA-26`, `KA-27`)
- **Method / Path**: `POST /admin/korean-academy/students/:studentId/reset-password`
- **처리 기준**:
  - 기존 비밀번호를 즉시 무효화하고 새 난수 임시 비밀번호를 생성합니다.
  - 학생 계정을 `mustChangePassword = true`로 전환해 다음 로그인 시 `KA-02`로 이동시킵니다.
- **Response `200 OK`**:
```json
{
  "studentId": 1025,
  "personalNumber": "00202613",
  "name": "이유니",
  "temporaryPassword": "Ku!7259m",
  "mustChangePassword": true,
  "resetAt": "2026-12-19T10:50:00+09:00"
}
```

### 5.6 엑셀 일괄 등록 양식 다운로드
- **Method / Path**: `GET /admin/korean-academy/students/bulk-template`
- **권한**: 생활원 관리자 전용
- **Response `200 OK`**:
  - `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
  - `Content-Disposition: attachment; filename="korean-academy-student-template.xlsx"`
  - 아래 `5.8` 표준 양식과 동일한 헤더·데이터 유효성·A열 텍스트 서식(`@`)이 적용된 `.xlsx` 파일 바이너리

### 5.7 학생 계정 엑셀 일괄 등록
- **Method / Path**: `POST /admin/korean-academy/students/bulk`
- **권한**: 생활원 관리자 전용
- **Request (`multipart/form-data`)**:
  - `file`: `.xlsx`, `.xls`, `.csv` 파일 (최대 `5MB`, 데이터 행 최대 `500행`)
- **처리 기준**:
  - 1행은 헤더 행으로 간주하고 2행부터 데이터 행으로 파싱합니다.
  - 각 행을 독립적으로 검증(필수값 누락, 기숙사/날짜 형식, `checkInDate <= checkOutDate`, 파일 내 중복 및 기존 DB 중복 `personalNumber`)합니다.
  - **부분 성공 허용**: 검증을 통과한 정상 행만 계정을 생성(각각 난수 초기 비밀번호 생성 및 `mustChangePassword = true` 설정)하고, 실패한 행은 `failed` 배열에 원본 엑셀 행 번호(`rowNumber`)와 오류 사유를 담아 반환합니다.
  - 요청 재시도 시 이미 생성된 `personalNumber`는 `409 DUPLICATE_PERSONAL_NUMBER` 사유로 `failed` 처리되어 중복 계정이 생성되지 않습니다.
- **Response `200 OK`**:
```json
{
  "totalCount": 3,
  "successCount": 2,
  "failureCount": 1,
  "created": [
    {
      "rowNumber": 2,
      "student": {
        "studentId": 1026,
        "personalNumber": "00202614",
        "name": "김유니",
        "dormitoryType": "1기숙사",
        "roomNumber": "301호",
        "checkInDate": "2026-03-01",
        "checkOutDate": "2026-06-20",
        "department": "한국어학당",
        "gender": "여",
        "nationality": "일본",
        "phoneNumber": "010-1111-2222",
        "residencyStatus": "ACTIVE",
        "mustChangePassword": true
      },
      "temporaryPassword": "Ab!9382k"
    }
  ],
  "failed": [
    {
      "rowNumber": 4,
      "personalNumber": "00202612",
      "name": "박유니",
      "code": "DUPLICATE_PERSONAL_NUMBER",
      "message": "이미 등록된 개인번호예요."
    }
  ]
}
```
- **Error**:
  - `400 INVALID_FILE_FORMAT` (지원하지 않는 확장자 또는 손상된 파일)
  - `400 INVALID_TEMPLATE_HEADER` (필수 헤더 열 누락)
  - `400 ROW_LIMIT_EXCEEDED` (500행 초과)
  - `413 PAYLOAD_TOO_LARGE` (5MB 초과)

### 5.8 엑셀 업로드 표준 양식 명세

| 열 | 헤더명 | 필수 | 형식 / 허용 값 | 예시 | 비고 |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `A` | `개인번호*` | 필수 | 문자열 (`text`) | `00202614` | **셀 서식 텍스트(`@`) 권장**, 앞자리 `0` 보존 |
| `B` | `이름*` | 필수 | 문자열 | `김유니` | 학생 실명 |
| `C` | `기숙사*` | 필수 | `1기숙사` \| `2기숙사` \| `3기숙사` | `1기숙사` | 정확한 기숙사명 |
| `D` | `호실*` | 필수 | 문자열 | `301호` | 배정 호실 |
| `E` | `입사 시작일*` | 필수 | `YYYY-MM-DD` (또는 엑셀 날짜 셀) | `2026-03-01` | KST 기준 날짜 |
| `F` | `입사 종료일*` | 필수 | `YYYY-MM-DD` (또는 엑셀 날짜 셀) | `2026-06-20` | `입사 시작일` 이상이어야 함 |
| `G` | `부서` | 선택 | 문자열 | `한국어학당` | 미입력 시 비노출 |
| `H` | `성별` | 선택 | 문자열 | `여` | 빈값 허용 |
| `I` | `국적` | 선택 | 문자열 | `일본` | 빈값 허용 |
| `J` | `전화번호` | 선택 | 문자열 | `010-1111-2222` | 빈값 허용 |

---

## 6. 생활원 관리자 — 서약서 운영 API (`KA-28`, `KA-29`)

### 6.1 학기별 서약서 설정 조회 (`KA-28`)
- **Method / Path**: `GET /admin/korean-academy/pledges`
- **Query**: `?year=2026&semester=1`
- **Response `200 OK`**:
```json
{
  "pledgeId": 15,
  "year": 2026,
  "semester": 1,
  "targetType": "KOREAN_ACADEMY",
  "title": "2026년 1학기 한국어학당 기숙사 입사서약서",
  "content": "생활원 공식 서약서 원문...",
  "startDate": "2026-02-20",
  "endDate": "2026-03-01",
  "updatedAt": "2026-02-15T09:00:00+09:00"
}
```
  - 미등록 학기인 경우 `200 OK`와 함께 `pledgeId: null, title: "", content: "", startDate: "", endDate: ""`를 반환하거나 `404`가 아닌 초기 상태 구조로 응답합니다.

### 6.2 학기별 서약서 설정 저장 (`KA-28`)
- **Method / Path**: `PUT /admin/korean-academy/pledges`
- **Request Body**:
```json
{
  "year": 2026,
  "semester": 1,
  "title": "2026년 1학기 한국어학당 기숙사 입사서약서",
  "content": "생활원 공식 서약서 원문...",
  "startDate": "2026-02-20",
  "endDate": "2026-03-01"
}
```
  - 학생별 개별 대상 선택 기능은 없으며, 해당 학기 입사 기간과 연결된 한국어학당 학생 전체에 적용됩니다.
  - 기존 제출 기록의 `contentSnapshot`은 변경되지 않습니다.
- **Response `200 OK`**: 저장된 서약서 설정 객체 반환.
- **Error**: `400 INVALID_INPUT`, `400 INVALID_DATE_RANGE` (`startDate > endDate`)

### 6.3 학기별 서약서 제출 현황 조회 (`KA-29`)
- **Method / Path**: `GET /admin/korean-academy/pledges/submissions`
- **Query**: `?year=2026&semester=1`
- **Response `200 OK`**:
```json
{
  "year": 2026,
  "semester": 1,
  "targetType": "KOREAN_ACADEMY",
  "pledgeTitle": "2026년 1학기 한국어학당 기숙사 입사서약서",
  "summary": {
    "totalCount": 2,
    "submittedCount": 1,
    "notSubmittedCount": 1
  },
  "items": [
    {
      "studentId": 1024,
      "personalNumber": "00202612",
      "name": "김유니",
      "dormitoryType": "1기숙사",
      "roomNumber": "301호",
      "pledgeTitle": "2026년 1학기 한국어학당 기숙사 입사서약서",
      "status": "SUBMITTED",
      "submittedAt": "2026-12-19T10:42:11+09:00"
    },
    {
      "studentId": 1025,
      "personalNumber": "00202613",
      "name": "이유니",
      "dormitoryType": "1기숙사",
      "roomNumber": "302호",
      "pledgeTitle": "2026년 1학기 한국어학당 기숙사 입사서약서",
      "status": "NOT_SUBMITTED",
      "submittedAt": null
    }
  ]
}
```
