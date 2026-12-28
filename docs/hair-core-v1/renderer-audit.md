# LOOKBOM 실시간 헤어 렌더러 감사

작성일: 2026-12-28. 기준 Site 소스 커밋: `4bb11e7c592ed58784f48ed86d240ddaa255d747` (v10). 읽기 전용 코드 감사이며 새 실사 품질 검증이나 운영 변경은 하지 않았다.

## 결론

현재의 주 경로는 **정면 사진에서 머리 부분을 잘라 얼굴 움직임에 맞춰 한 장의 평면으로 붙이는 2.5D 합성**이다. 얼굴은 추적하지만 개인 두상에 맞는 3D 머리, 관찰되지 않은 피부·귀·옷 복원, 장면 조명 일치까지 구현한 상태가 아니다. 가발처럼 보이는 현상은 색감 조정 한두 개로 해결할 문제가 아니라 표현·가림·개인화 구조의 한계다.

`engine.mjs:37,122-127`은 사진 라이브러리 로딩에 성공하면 절차적 3D hair-card 모델을 사진 모델로 대체한다. v10 실제 SDK 헤드리스 기록도 여섯 스타일 모두 `photo-2.5d`로 동작했다. 따라서 절차적 3D 재질만 개선하면 현재 사용자에게 보이는 주 경로는 바뀌지 않을 수 있다.

## 가발 느낌을 만드는 원인과 코드 근거

| 우선순위 | 원인 | 현재 코드/관찰 | 실제 영향 |
|---|---|---|---|
| P0 | 단일 정면 평면 | `photo-hair.mjs:24-31,168,184-192`: canonical z=5, 꼭짓점4개, 삼각형2개, `reference-front-plane` | 고개를 돌려도 머리의 앞·뒤 깊이나 옆머리가 생기지 않는다. 양면 텍스처는 숨겨진 뒷모습을 만들지 못한다. |
| P0 | 원래 머리가 그대로 남음 | `engine.mjs:32`와 `browser-ar.js`의 기본 `removeHair:false`; `cleanup.mjs:1-2,44-45,150-152`는 생성 복원이 아닌 주변 배경 복사 | 긴머리 위에 단발이 더해지거나 원래 앞머리와 새 앞머리가 겹친다. 정리 ON이어도 가려진 얼굴·옷을 만들어내지 않는다. |
| P0 | 사진 모드 깊이 가림 OFF | `engine.mjs:85`에서 `!photographic`; 절차적 모델만 근사 구체 occluder 사용(`96-98`) | 귀·관자·얼굴 앞뒤 관계가 맞지 않는다. 사진 평면 전체를 켜는 현재 구체만으로 바꾸면 앞머리까지 잘릴 수 있으므로 앞/뒤 레이어 분해가 필요하다. |
| P1 | 개인화가 얼굴의 균일 스케일/이동에 한정 | `engine.mjs:69-84`, `fit.mjs:68-79`; 수동 scale/lift만 노출(`browser-ar.js:429-449`) | 두개골 폭·높이·헤어라인·정수리·가르마가 다를 때 외곽 볼륨과 뿌리가 안 맞는다. face fit RMSE가 낮아도 머리 fit이 좋다는 뜻은 아니다. |
| P1 | 촬영 사진의 조명이 그대로 붙음 | `photo-hair.mjs:188`: `MeshBasicMaterial`, `toneMapped:false` | 머리의 하이라이트·색온도가 사용자의 얼굴/방 조명과 무관하게 고정된다. 현재 씬의 조명(`engine.mjs:93-94`)도 이 사진 재질에는 영향을 주지 않는다. |
| P1 | 헤어라인/잔머리를 보존할 고해상도 matte 부족 | 참조 segmentation 256 모델, 512px 사진, 보수적 hair confidence threshold(`photo-hair.mjs:66-92`), cleanup 분석 긴변256(`cleanup.mjs:226-227`) | 가는 모발을 잘라내거나 저해상도 경계가 부자연스럽다. 얼굴 보호를 위한 현재 보수성은 유지하되 전용 고해상도 경계 보완이 필요하다. |
| P1 | 시간축 정합/필터 없음 | 프레임마다 직접 `head.matrix.copy(...matrix.data)` (`engine.mjs:78-80`); cleanup은 매 프레임 캐시 초기화(`cleanup.mjs:224`) | 추적·마스크의 작은 오차가 머리 떨림/윤곽 깜박임으로 보일 가능성이 있다. 정적 코드 감사로 실제 폰 떨림 크기까지 확정하지 않았다. |
| P1 | 모질 설문과 렌더링이 분리 | `styles.mjs`는 스타일별 고정 프로필; 엔진 입력은 styleId, scale, lift, 표시/정리 플래그 | 고객의 굵기·곱슬·숱·손상이 모델에 반영되지 않는다. 실시간 RGB만으로 모질/시술 가능성을 정확히 판정한다고 주장하면 안 된다. |
| P2 | 움직임이 모두 강체 | photo plane 또는 정적인 hair-card geometry를 머리 행렬로 이동; strand dynamics 없음 | 긴머리도 머리에 딱 붙어 같은 각도로 움직인다. 단, 물리 시뮬레이션보다 위 P0 해결이 먼저다. |
| P2 | 모바일 성능 병목 | 기본 `intervalMs=50` (`browser-ar.js:103`) → 처리 상한 약20fps; 얼굴 추론→segmentation→CPU 복사/탐색/업샘플→합성이 직렬 | 렌더30fps 목표와 현재 처리 간격이 다르다. FPS·end-to-end 지연·발열은 실기기에서 측정해야 한다. 현재 `inferenceMs`는 face 추론 시간 중심이라 전체 시간을 대변하지 않는다. |

## 이미 확보한 자산

- 명시적 카메라 동의, 모델보다 권한 먼저 요청, 종료/실패 시 트랙과 SDK 자원 정리.
- MediaPipe 얼굴 landmark와 변환행렬, weak-perspective fit, 6개 스타일 선택/원본 비교/캡처.
- 장면 가림용 근사 두상과 독립 절차적 3D hair cards. 새 3D 자산·scalp fitting의 출발점으로 사용 가능.
- 원본 얼굴/피부/옷을 함부로 덮지 않는 보수적 마스크 보호, on-device 처리.
- 실제 SDK의 헤드리스 기능 검증과 정적/단위 테스트. 이는 작동·수명주기 증거이며 자연스러움의 증거와 다르다.

## 여섯 스타일과 fallback 추가 점검

기존 `web/assets/style-{layered,bob,parting,softbob,wave,color}.webp` 여섯 장을 직접 열어 확인했고 SHA256도 모두 달랐다. 사진 경로는 `photo-hair.mjs:135-143`에서 스타일별 자산을 읽고, `164-169`에서 별도 texture entry를 만든다. 하나의 bob 사진을 여섯 이름으로 재활용한 구조는 아니다.

| ID | 사진에서 확인한 인상 | 절차적 프로필의 대표 차이 |
|---|---|---|
| layered | 어깨 부근 레이어와 커튼 앞머리 | endY -23.5, wave0.65, layering5, curtain |
| bob | 짧은 슬릭 보브와 옆가르마 | endY -10, wave0.06, layering0.45, sweep |
| parting | 짧은 남성 가르마 | endY -2.3, wave0.38, mens fringe |
| softbob | 둥근 짧은 단발, 가벼운 앞머리 | endY -8.4, curl1.9, curtain |
| wave | 긴 웨이브와 커튼 앞머리 | endY -34, wave1.65, layering4.4 |
| color | 밝은 애쉬 브라운 긴 생머리 | endY -27.5, wave0.12, center fringe, tint#756454 |

`styles.mjs:3-34`에서 `color`는 색상명인 “소프트 애쉬 브라운”을 컷들과 나란히 고유 스타일로 표현한다. 실제 자산과 절차적 형상도 긴 생머리라서 사용자는 색만 바뀌는 것인지 컷까지 바뀌는 것인지 구분하기 어렵다. 후속 데이터 모델은 `cut + length + fringe + texture + color` 축으로 나누고, 가능한 조합을 스타일 명세로 제한하는 편이 낫다. 현재 six IDs는 이전 저장 카드 호환용으로 남길 수 있다.

참조 사진은 대체로 완전 정면이 아니라 조금 돌아간 얼굴/머리다. 고정 z 평면 역변환은 원본의 찍힌 3차원 머리/귀 뒤 영역을 복원하지 못하므로 원본의 원근·그림자도 텍스처에 남는다.

fallback은 `geometry.mjs:48-83,86-131`에서 각 프로필로 새로운 crown/side/fringe/flyaway 곡선들을 생성하며 동일 bob shell을 복제하지 않는다. 그러나 `material.mjs:9-25`의 diffuse/normal/roughness atlas 수식은 스타일과 무관하게 동일하고, `35-40`에서 tint와 재질 값만 스타일별로 적용한다. 카드의 실제 모발별 흐름을 담은 스캔/artist-authored grooming이 아니다. **코드상 3D라는 사실만으로 사진 수준이라고 판정할 수 없고, v10 기존 헤드리스는 photo2.5D 경로만 실행했으므로 fallback의 실사 수준은 검증하지 않았다.**

`styles.mjs:1-2`의 “their pixels are not used as textures” 주석은 procedural 경로만 설명하며 현재 photo library 주 경로와 일치하지 않는다. 후속 개발 문서에서 두 경로를 정확히 구별해야 한다.

## 권장 개발 순서

1. **평가 장치부터 고정**: 동일 입력·동일 움직임·동일 스타일로 baseline/후보 렌더를 병렬 재생하고 screenshot/video+설정+소스 해시+프레임 시간 저장. 현재 2.5D와 procedural3D를 둘 다 baseline으로 남긴다.
2. **표현 경로 교체**: 정면사진 단일 평면을 최종 실시간 경로로 확장하지 않는다. 3D scalp + front/side/back hair-card 자산 + 헤어라인 alpha layer + depth 가림을 도입한다. 첫 검증 범위는 정면±30도와 1~2개 스타일이다. 모든 방향/여섯 스타일 출시를 먼저 약속하지 않는다.
3. **기존 머리 처리 분리**: 원래 머리를 target hair가 덮는 영역 / 배경을 드러내는 영역 / 얼굴·귀·목·옷을 새로 드러내는 영역으로 구분한다. 마지막 영역은 현재 주변배경 복사로 해결 불가. 묶은머리 촬영 모드와 고품질 정지사진 복원을 병행하고, 영상 생성 복원은 별도 연구 트랙으로 둔다.
4. **개인 fit과 시간축 보완**: 정면+좌우 짧은 스캔 또는 사용자 조정으로 scalp/hairline 교정, One Euro류 적응형 pose filtering 및 quaternion 보간, mask warp/temporal confidence. 과한 smoothing에 의한 지연과 추적 복귀 튐을 함께 평가한다.
5. **색/조명·모발 재질**: 장면의 노출/화이트밸런스 적응, tangent 방향 anisotropic hair shader, roots/tips/strand alpha, skin-hair 접촉 그림자. 단순 CSS 블러는 헤어라인 해법이 아니다.
6. **모질·시술 현실성**: 사용자 제공 숱/곱슬/굵기/기장 등을 렌더 파라미터와 별도의 시술 상담 규칙으로 연결. 영상만으로 정확한 손상도·화학 시술 적합성은 판정하지 않는다.

## 자율 테스트에서 분리할 항목

| 자동화 가능 | 필요한 기준 | 성공으로 쓰면 안 되는 대체 지표 |
|---|---|---|
| 코드·자원·작동 회귀 | SDK실행, 스타일 전환, 캡처, 취소·종료, 컨텍스트 손실, 예외 | 테스트137개 통과 ⇒ 실사 자연스러움 |
| 정지시 떨림 | 고정 카메라/머리 입력, 머리 정렬 좌표의 pose-normalized 잔차 | 사람의 실제 이동을 jitter로 계산 |
| 마스크 경계 | 동의한 영상+수동 hair alpha/경계 annotation | 임의 segmentation이 그린 mask와 자기 자신 비교 |
| 가림/얼굴 보호 | 귀·손·안경·목·옷별 annotation과 허용 편집 영역 | 얼굴 영역 차이0만으로 좋은 합성 판정(앞머리가 얼굴을 가리는 것은 정상일 수 있음) |
| 속도 | capture→composite timestamps, 실제 렌더FPS, p50/p95, 해상도/기기/열 상태 | face inferenceMs만 측정하거나 데스크톱 synthetic를 스마트폰 성능으로 사용 |
| 자연스러움 | 블라인드 A/B, 헤어라인/잔머리/볼륨/조명/기존머리 잔존 별 평점 | CLIP/LPIPS/SSIM 하나로 미용 결과·신원 보존 완료 판정 |

권장 테스트 세트는 합성 마네킹(정답 depth/segmentation/pose 확보), 기존 생성 얼굴(회귀), 명시 동의한 다양한 실제 머리·조명·피부색·안경 영상(도메인 검증), Android/iPhone 실기기(권한/성능)로 나눈다. 동의·자산 사용권·보관 범위를 확인하고 원본 얼굴 영상은 공개 저장소나 일반 source ZIP에 넣지 않는다.

## 실제 검증 한계

이번 감사는 코드를 읽고 v10 기존 보고서를 대조했다. 새 실제 얼굴/스마트폰 검사는 하지 않았다. 기존 `work/LOOKBOM_headless_v10/REPORT.md`의 animated `current.png`는 2D 합성 입력이며 실제 머리의 다각도·귀/손 가림·머릿결 정답을 제공하지 않는다. 현재의 미용상 자연스러움, 모질 정확도, 모든 각도 실사, 실제 시술 가능성은 미검증이다.
