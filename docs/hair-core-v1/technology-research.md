# 룩봄 자연스러운 헤어 시뮬레이션 기술 조사

조회일: 2026-12-28. 공식 개발 문서·저자 저장소·논문을 확인했다. 실제 모델 설치, 가중치 다운로드, 유료 호출, 사용자 얼굴 전송, 운영 변경은 수행하지 않았다. 아래 **사실**은 링크에 근거한 내용이며 **룩봄 제안**은 아직 구현·스마트폰 실측 전인 설계다.

## 권고 결론

룩봄은 두 결과를 같은 스타일 명세로 연결해야 한다. **라이브 카메라는 움직임과 길이·실루엣 선택**, **촬영 후 고품질 결과는 기존 머리 제거와 정교한 모발·헤어라인 확인**을 맡긴다. 최종 목표는 둘의 시각적 차이를 줄이는 것이다. 라이브 자연스러움이 핵심이라는 제품 요구는 유지하되, 정지사진 연구 모델을 매 프레임 호출해 실시간이라고 부르지 않는다.

무료 브라우저 엔진을 유지하는 1차 개발은 MediaPipe 얼굴/머리 구역 추적 + 고품질 자체 3D 헤어카드 + 시간 안정화 + 광원/가림 합성에 집중하는 것이 현실적이다. 생성형 복원은 별도 파이프라인이며, 먼저 정지사진 벤치마크와 라이선스 검증을 통과시켜야 한다. 특히 긴 머리를 단발로 줄일 때 원래 머리가 가렸던 옷·목·배경은 얼굴 추적이나 마스크만으로 복구할 수 없다.

## 1. 왜 가발처럼 보이는가

**기술적 설명·설계 판단:** 얼굴 위에 헤어 영역을 정렬하는 것만으로는 실제 머리와 결합되지 않는다. 다음 문제가 각각 별도 해결 대상이다.

| 문제 | 필요한 기술 | 검증 방법 |
|---|---|---|
| 머리가 머리 위에 뜨거나 두상이 과대함 | 얼굴 좌표계와 두상·두피 피팅, 사용자 캘리브레이션 | 고정 얼굴과 회전 영상에서 뿌리 위치 오차·스케일 변화 |
| 이마 경계가 뚝 끊김 | 헤어라인 잔머리, soft-alpha matting, 피부/두피 접촉 그림자 | 이마·관자놀이 확대 crop, 경계 F-score/SAD |
| 기존 머리가 새 머리 옆·어깨 아래로 남음 | hair parsing + 삭제 영역 정의 + 배경/피부/옷 복원 | old-hair 영역의 잔존율, 피부/옷 손상률 |
| 머릿결이 종이/플라스틱처럼 보임 | 방향성 반사, strand/clump 변주, root-to-tip 색, 여러 깊이의 hair cards | 방향·광원별 crop과 정면/측면 비교 |
| 회전할 때 다른 면이 늘어남 | 정면 2D 면 대신 3D 볼륨과 옆/뒷면 자산 | yaw ±15/30/45도 및 pitch 영상 |
| 얼굴·안경·손·귀와 앞뒤가 이상함 | depth/face/head occluder + semantic occlusion mask | 손이 얼굴 앞을 지나감, 귀·안경·어깨 교차 |
| 경계가 떨리고 머리가 뒤늦게 따라옴 | pose와 mask의 시간 정렬, 적응형 smoothing, frame-drop 관리 | p95 end-to-end 지연, 정적 jitter, 동작 후 settle time |
| 조명과 색이 따로 놂 | 카메라 색공간/노출 보정, 조명 추정, 환경광·주광 반영 | 따뜻한/차가운/역광/저조도 테스트 |

사실과 추론을 구분해야 한다. 예를 들어 마스크 확률값에 Gaussian blur를 준 결과는 부드러운 합성이지만, 개별 머리카락에 대한 실제 alpha matting 정답을 얻은 것은 아니다.

## 2. 권장 브라우저 스택

### 얼굴·두상 추적

**사실:** MediaPipe Face Landmarker는 얼굴 3D landmark, blendshape와 transformation matrix를 제공한다. 머리카락 모양 생성이나 가려진 두피 복원 모델은 아니다. 공식 Web 예제는 `VIDEO` 모드와 프레임 타임스탬프를 사용한다. [Face Landmarker 공식 가이드](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker?tab=Web)

**룩봄 제안:** 기존 Face Landmarker를 유지하고 transformation matrix를 일관된 head-space로 변환한다. 얼굴에서 추정한 skull prior를 사용자 캘리브레이션과 결합한다. 얼굴 랜드마크만으로 실제 뒤통수·두피의 정답이 생기는 것은 아니므로 정면/약측면 지원 범위를 명시한다. 저신뢰도나 과도한 회전 시 이미지를 억지로 붙이는 대신 안내·원본 복귀로 처리한다.

**사실:** Google 공식 Web 샘플에는 이미지 프레임을 `ImageBitmap`으로 넘겨 추론 시간을 반환하는 worker 구현이 있다. 이것은 특정 룩봄 대상 기기에서 GPU worker가 모두 동작한다는 보장은 아니다. [공식 worker 샘플](https://github.com/google-ai-edge/mediapipe-samples-web/blob/main/src/workers/face-landmarker.worker.ts)

**룩봄 제안:** 추론 큐는 최신 프레임 1개만 유지하고 이미 오래된 프레임은 버린다. 얼굴 추적, 구역 분할, 렌더 주기를 분리해 각각 측정한다. Worker/OffscreenCanvas 경로는 기능 감지와 실기기 검증 후 사용하며, 호환 경로를 유지한다.

### 기존 머리 구역·가림 구역 분리

**사실:** MediaPipe는 hair-only 512×512 모델과 selfie-multiclass 256×256 모델을 제공한다. multiclass는 배경/머리/몸 피부/얼굴 피부/옷/기타로 구분한다. 이 구분은 pixel category이며 옷 뒤에 숨은 표면을 만들어 주지 않는다. 공식 benchmark의 Pixel6 GPU 평균은 HairSegmenter 약52ms, Multiclass 약71ms로 제시되지만 룩봄 브라우저·현재 기기 실측과 다르다. [Image Segmenter 모델·벤치마크](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter)

**룩봄 제안:** 모든 모델을 매 프레임 중복 실행하지 않는다. 현재 multiclass를 기준으로 측정한 뒤, hair-only + 별도 필요한 mask 조합이 실제 정확도/성능에서 나을 때만 교체한다. 경계 주변 crop만 고해상도로 refine하고, motion-compensated mask blending을 비교한다. 원본 머리 삭제 영역·새 머리 영역·손/얼굴 보호 영역을 서로 다른 레이어로 기록한다.

**인접 후보:** MODNet은 portrait foreground alpha를 추정하는 모델이며 hair-only parsing을 대체하지 않는다. 공식 코드 Apache2.0 표기, 별도 가중치는 원본 배포 조건 확인이 필요하다. RVM은 recurrent state를 이용하는 인물 matting 모델로 GPL3.0이다. 두 모델 모두 새 헤어스타일을 만들어 주거나 긴머리가 가린 옷을 복원해 주지는 않는다. 룩봄의 머리 교체에 즉시 번들링할 후보로 확정하지 않는다. [MODNet](https://github.com/ZHKKKe/MODNet), [MODNet pretrained 안내](https://github.com/ZHKKKe/MODNet/blob/master/pretrained/README.md), [RVM](https://github.com/PeterL1n/RobustVideoMatting)

### 헤어 자산·렌더링

**룩봄 제안:** 룩봄 자체 스타일별로 glTF/GLB 3D hair cards를 제작한다. 헤어라인용 얇은 잔머리, 안쪽 볼륨, 외곽 실루엣, 옆머리·뒷머리·앞머리를 구분한다. 필요한 맵은 base color, alpha, normal, roughness, flow/anisotropy, root-to-tip tint다. 얼굴/목 occluder와 hair-depth를 함께 합성하고, 가르마·볼륨·길이·웨이브를 style manifest로 관리한다. 뒷면 정보가 없는 정면 PNG를 넓은 각도까지 늘리는 경로는 고품질 완료 조건에서 제외한다.

**사실:** Three.js `MeshPhysicalMaterial`은 anisotropy와 방향 map을 제공하고 일반 material보다 pixel 비용이 높다. 공식 문서의 기본 설명은 범용 PBR이므로 모발 전용 산란 모델이 자동 적용된다고 해석하면 안 된다. [Three.js 공식 문서](https://threejs.org/docs/pages/MeshPhysicalMaterial.html)

**룩봄 제안:** 첫 비교는 기존 material vs anisotropy hair-card material로 하고, 모바일 비용이 과하면 Kajiya–Kay 계열의 가벼운 방향성 specular 셰이더를 자체 구현해 비교한다. Marschner 계열 정교한 strand shading은 상위 품질 연구 후보로 두며 처음부터 모든 strand를 물리 시뮬레이션하지 않는다. 적은 guide strand와 damping/충돌로 움직임을 만들고 hairline 뿌리는 두피에 고정한다. 움직임 품질보다 정합·잔존 머리 제거·경계 품질을 먼저 해결한다.

## 3. 생성형·3D 연구 후보와 상용 채택 판단

아래 공개 저장소를 열람했다. 외부 코드를 실행하거나 가중치를 내려받지 않았다. 저장소 license 표기와 각 모델 가중치·상위 모델·데이터 권리는 별개다. 표의 판정은 제품 기술 선정 상태이며 법률 자문이 아니다.

| 후보 | 공식 확인 범위 | 코드 조건 | 가중치·의존 권리 | 룩봄 판정 |
|---|---|---|---|---|
| HairFastGAN, NeurIPS2024 | 정지사진 shape/color transfer, 저자 보고 V100에서 일부 시나리오 <1초. Linux/CUDA 전제 | MIT | 공식 HuggingFace weights repo도 MIT 표기. 그러나 ArcFace, StyleGAN, FSE, e4e, SEAN 등 bundled dependency 개별 조건은 이번 조사에서 완결 검증 안 됨 | **GPU 정지사진 벤치마크 후보, 제품 미승인**. 모바일 30fps 근거로 쓰지 않음 |
| Stable-Hair, AAAI2025 | Bald Converter 후 Hair Extractor + identity 보존 단계. 저자도 1단계 품질이 전체를 좌우한다고 명시 | Apache2.0 | 공식 stage1/2는 Drive 배포. 각각의 weights license·SD1.5·학습데이터 및 부속모델의 상용 권리 **미검증** | **머리 제거/identity 보존 설계 참고 + 검증 후보**, 바로 상용 번들 금지 |
| HairFusion, AAAI2025 | hair-agnostic input, 주변 특징 보존, GPU 정지사진 inference 공개 | CC BY-NC-SA4.0 | 별도 checkpoint·RealisticVisionV5.1 VAE·DensePose 등이 필요. 저장소 비상업 조건만으로도 현 제품 채택 불가 | **상용 제품 후보 제외**, 비교 구조 참고 |
| DiffLocks, CVPR2025 | 단일 이미지에서 3D strand 기반 hair 생성. CUDA kernels·체크포인트 필요 | Non-Commercial Scientific Research Use Only | license가 Model & Software 및 파생물까지 명시 | **상용 제품 후보 제외**. 3D asset 생성에 무단 사용하지 않음 |
| HairShifter,2025 | anchor-frame hair transfer 후 animation으로 video temporal consistency 연구 | arXiv는 코드 공개 예정이라 서술 | 공식 공개 코드·가중치·상용 조건은 이번 조사에서 **확인 못함** | **중장기 video 연구 참고**, 준비된 무료 상용 엔진으로 추천하지 않음 |

근거:

- [HairFastGAN 코드와 하드웨어 조건](https://github.com/AIRI-Institute/HairFastGAN), [MIT license](https://github.com/AIRI-Institute/HairFastGAN/blob/main/LICENSE), [공식 pretrained 모델 카드](https://huggingface.co/AIRI-Institute/HairFastGAN), [weights 하위 구성](https://huggingface.co/AIRI-Institute/HairFastGAN/tree/main/pretrained_models), [논문](https://arxiv.org/abs/2404.01094).
- [Stable-Hair 코드·두 단계·제약](https://github.com/Xiaojiu-z/Stable-Hair), [Apache2.0 license](https://github.com/Xiaojiu-z/Stable-Hair/blob/main/LICENSE), [원본 README의 공개 모델/한계](https://raw.githubusercontent.com/Xiaojiu-z/Stable-Hair/main/README.md).
- [HairFusion 원본 README·라이선스·체크포인트](https://github.com/cychungg/HairFusion/blob/main/README.md), [논문](https://arxiv.org/abs/2408.16450).
- [DiffLocks 프로젝트](https://radualexandru.github.io/difflocks/), [코드·모델 적용 라이선스](https://github.com/Meshcapade/difflocks/blob/main/LICENSE).
- [HairShifter 논문](https://arxiv.org/abs/2507.12758).

**추가 주의:** ArcFace라는 알고리즘 이름을 쓴다고 상용 weight 사용권이 생기지 않는다. 예를 들어 InsightFace는 코드와 학습모델 조건을 구분한다. likeness 평가용 임베딩을 도입하더라도 특정 얼굴 인식 weight를 자동 다운로드하지 말고 허용 범위를 따로 확인한다. [InsightFace 공식 라이선스 안내](https://github.com/deepinsight/insightface#license)

## 4. Snap과 Banuba가 해결하는 범위

**사실:** Snap에는 단순 염색 외 **Hair Simulation**과 **Hair Component**가 있다. 공식 문서가 설명하는 구조는 ML bald layer, head/neck occluder·collider, strand generation, gravity/충돌, 전용 hair material·direction map·post blur다. Hair Component 문서에 Camera Kit 지원이 표시된다. [Hair Simulation template](https://developers.snap.com/lens-studio/features/ar-tracking/face/face-templates/hair-simulation), [Hair Component](https://developers.snap.com/lens-studio/features/ar-tracking/face/hair-simulation)

**룩봄 판단:** 'Snap은 염색만 가능'이라고 단정하면 틀린다. 룩봄 스타일을 제작해 엔진을 이용할 수 있다. 다만 현재 프로젝트는 Lens Studio cloud build의 그래픽 장치 문제로 막혔고 발행된 자체 렌즈가 연결된 상태가 아니다. 해당 병목을 해결한 뒤 같은 입력/평가표로 browser path와 비교해야 한다. 문서상 지원이 현재 기기에서의 품질·비용·발행 성공을 보증하지 않는다.

**사실:** Banuba는 웹/앱 virtual hairstyle, 추적, hairline/geometry, texture/lighting/motion을 판매 페이지에서 제시한다. 별도 hairstyle 제품 페이지는 웹의 cloud processing을 언급하고 통합 hair AI 페이지는 on-device processing을 강조한다. 따라서 공개 마케팅 문구만으로 선택한 SKU의 데이터 처리 위치를 확정할 수 없다. [Virtual Hairstyle](https://www.banuba.com/virtual-hairstyle-try-on), [Hair AI](https://www.banuba.com/hair-ai)

**룩봄 판단:** 같은 6스타일·같은 동의된 입력으로 샘플 결과, custom asset 호환, 실제 브라우저/기기 처리 위치, offline 가능 여부, quota·과금·장기사용 조건을 확인한 뒤 비교한다. 기존 메이크업 도구 가격을 hairstyle SDK 가격으로 인용하지 않는다. 현재 사용자 지시만으로 유료 계약·trial 약관·외부 얼굴 업로드를 시작하지 않는다.

## 5. 고품질 파이프라인 제안

```text
camera permission → 로컬 품질 체크/짧은 캘리브레이션
  ├ live: 얼굴+머리 추적 → 원래 머리 구역/가림 구역 → 시간 안정화
  │       → 두피 피팅 + 자체 3D hair → lighting/occlusion composite
  │       → 원본 비교·길이/가르마/볼륨 조절·저장
  └ 선택 촬영+전송 동의: identity/보호영역 고정 → old-hair 제거·복원
          → 선택된 동일 style reference로 생성 → 경계 refinement
          → 원본과 보호영역 비교/품질 판정 → 상담 이미지
```

라이브는 프레임별 가상 헤어의 일관된 좌표계·마스크 시점이 중요하다. 고품질 생성은 얼굴·옷·안경·배경 보호와 모델의 허구 생성 여부가 중요하다. 서버 생성 결과를 한 번 얻은 뒤 얼굴 움직임으로 단순 warp하면 제한된 각도에서 보완은 가능하지만, 옆모습·가림·새로 드러난 부분의 정답이 생기지는 않는다. multi-view/temporal conditioning 연구가 필요한 별도 단계다.

브라우저 inference에 프레임별 API 토큰은 필요 없지만 모델 다운로드·브라우저 GPU 메모리·배터리 비용은 존재한다. 서버 GPU/video는 네트워크 지연·대역폭·추론 단가·대기열·개인정보 관리가 추가된다. 현재 OpenAI 크레딧 소진을 headless로 우회할 수는 없다. API 재개만으로 라이브가 photoreal로 전환되는 것도 아니다.

## 6. 반드시 분리할 검증

**헤드리스가 증명하는 것:** 정해진 영상에서 모델 로딩/프레임처리/스타일전환/캡처/해제, 크래시, 정합 수치, 시간지연·회귀. 합성 입력으로 SDK가 실행됐다는 결과와 실사 자연스러움은 다른 주장이다.

**정답이 있어야 수치화 가능한 것:** old-hair 잔존율, hairline alpha 오차, occlusion 정확도, 원래 가려진 옷·피부의 복원 정답. synthetic renderer의 GT는 해당 합성 조건에만 유효하며 실제 사람 일반화 점수로 표기하지 않는다. 실제 사람의 hairstyle swap은 단일 정답이 없으므로 미용사·사용자 blinded A/B와 보존영역 검사가 함께 필요하다.

**실제 휴대폰 필수:** Android Chrome과 iPhone Safari, 보급/중급/상급 기기, 카메라 허용, 색/노출, 발열·5분 이상 지속속도, 회전·손가림·안경, 빠른 재진입. desktop GPU headless FPS를 모바일 FPS로 대체하지 않는다.

**핵심 제품 완료 판정 제안:** 먼저 6스타일 전체의 실패 케이스를 분류하고 1개 대표 스타일을 end-to-end 개선해 A/B 우위를 입증한다. 해당 자산/렌더 규격을 나머지 스타일에 적용한다. 평균점수로 긴머리→짧은머리 실패를 숨기지 않는다. 미용사에게 길이/실루엣/앞머리/볼륨 전달이 정확한지도 별도 평가한다. 실제 모질·손상도·시술 가능 여부를 카메라 합성만으로 확정하지 않는다.

## 7. 착수 우선순위

1. 재현 가능한 시뮬레이터에 원본/현행/후보, 머리 mask·alpha·pose·timing debug를 함께 저장한다. 고객 사진은 기본 외부 전송하지 않고 명시 동의된 QA 자료만 사용한다.
2. 기존 머리 남는 영역과 머리-얼굴 정렬부터 수치·crop으로 잡는다. 얼굴 부위를 임의로 다시 생성하지 않는 보호영역 규칙을 둔다.
3. 정면 PNG 의존을 줄이고 자체 3D 카드 자산·헤어라인·재질을 한 스타일에서 검증한다.
4. occlusion, 조명, 시간 안정화를 적용하고 합성/실사/모바일 결과를 분리해 비교한다.
5. 생성형 정지사진 엔진은 별도 GPU 실험·권리 검토·비용 측정 후 선정한다. 모델 이름만으로 채택 확정하지 않는다.
6. 라이브 생성형 비디오는 1~5의 기준점 이후 R&D로 다룬다. 무료 모바일 웹에서 모든 각도 실사 헤어 교체를 단번에 완료한다고 약속하지 않는다.
