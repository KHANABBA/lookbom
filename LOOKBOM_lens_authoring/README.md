# 룩봄 오리지널 단발 메시 · 엔진 독립 제작 준비물

이 폴더는 **기존 룩봄 `bob` 스타일을 따라가기 위한 첫 3D 추종 PoC 소스**입니다. 사실적인 완성 헤어 모델이나 완성 Lens, 퍼블리시 가능한 Lens Studio 프로젝트, 실제 착용 검증 결과가 아닙니다. `.lsproj`/`.esproj` 포맷을 추정해서 만들지 않았습니다.

OBJ/MTL은 특정 AR 엔진에 종속되지 않는 중립 소스입니다. Snap Camera Kit를 선택하든 별도 브라우저 추적/Web3D 조합을 선택하든 사용할 수 있습니다. 이 폴더 생성은 Lens Studio 설치나 Snap 엔진 채택을 전제로 하지 않습니다. glTF 변환과 각 엔진의 런타임 연결은 포함하지 않습니다.

## 포함 파일

| 파일 | 용도 |
| --- | --- |
| `lookbom_bob.obj` | 삼각형 면·UV·면 법선을 포함한 짧은 단발 메시 |
| `lookbom_bob.mtl` | 외부 텍스처가 없는 4가지 브라운 계열 재질 |
| `generate-bob.mjs` | Node.js 기본 모듈만 사용하는 절차 생성기와 기하 검증 |
| `geometry-validation.json` | 생성 시 수행한 메시 검사 결과 |
| `LICENSE.txt` | 이 폴더의 오리지널 코드·메시·재질 사용 허락 |

원본 카드의 연결은 `web/store.js`의 `styleId: bob`, 이름 **슬릭 보브**, 앞머리 **없음**, 예시 이미지 `web/assets/style-bob.webp`입니다. 해당 이미지를 직접 확인하고 **이마를 드러내는 가르마, 작은 비대칭 볼륨, 매끈한 옆 실루엣, 턱선의 간결한 끝선, 한쪽 귀 뒤로 넘긴 방향**을 절차 모델의 구조에 반영했습니다. 예시 이미지의 픽셀이나 외부 3D 모델·텍스처를 가져오지는 않았습니다.

가느다란 모발, 실제 가르마 선, 정교한 귀 노출·끝선과 같은 특징은 아직 재현되지 않습니다. 이 모델은 최초의 구조 추종 PoC이며 원본 카드 디자인과 동일하다고 볼 수 없습니다. 원본 카드 사진은 결과물에 복사하거나 재배포하지 않았습니다.

**이 메시의 대상 스타일은 `bob` 하나뿐입니다.** `layered`, `parting`, `softbob`, `wave`, `color`에 같은 메시를 임의로 매핑하지 않습니다. 앱·서버의 기존 스타일 매핑이나 설정은 변경하지 않았습니다.

## 단위와 방향

- 제작 규약은 **1 OBJ 단위 = 1 cm**, `+Y` 위, `+Z` 얼굴 앞, `+X` 착용자 오른쪽입니다.
- 원점은 대략적인 머리 중심을 가정합니다. 실제 Head Binding 원점이나 사람별 두상과 정확히 일치한다는 의미가 아닙니다.
- OBJ 자체는 단위 정보를 저장하지 않습니다. 기본 제작 단위가 cm인 Lens Studio에서도 Import와 Inspector의 실제 크기·축을 반드시 확인하세요.
- 전체 크기는 대략 가로 20 cm, 위아래 22 cm, 앞뒤 19 cm 수준입니다. 정확한 수치는 `geometry-validation.json`에 있습니다.
- Inspector에서 초기 Scale은 `1, 1, 1`로 확인하되, 축/Import 스케일이 다르거나 두상과 맞지 않으면 Move/Rotate/Scale을 조정하세요. 자동 사이즈 보정은 구현하지 않았습니다.

## Snap / Lens Studio를 선택할 때의 적용 순서

1. Camera Kit SDK와 호환되는 Lens Studio를 준비하고, Camera Kit 대상으로 새 프로젝트를 만듭니다. SDK와 Lens Studio의 버전 호환성은 별도로 확인해야 합니다.
2. OBJ와 MTL을 같은 폴더에 둔 채 Asset Browser에 가져옵니다. 생성된 3D prefab을 Scene Hierarchy에 넣고 4개 재질이 연결되었는지 확인합니다. MTL 자동 변환은 실제 Editor에서 아직 검증하지 않았습니다. 재질이 빠지면 각 영역에 같은 이름의 불투명 재질을 직접 연결하세요.
3. Scene Hierarchy의 `+ → Face → Head Binding`을 추가합니다. `Face Index: 0`, `Attachment Point Type: Head Center`를 선택합니다.
4. 가져온 단발 prefab을 **Head Binding의 자식**으로 옮깁니다. 얼굴의 앞·좌·우 방향에서 이마·귀·목을 확인하면서 위치, 회전, 크기를 조정합니다. 앞쪽 빈 공간이 얼굴을 향하도록 축을 맞추세요.
5. 기본으로 추가되는 **Face Occluder**를 유지하고, 머리 뒤로 가야 할 메시가 얼굴 위로 비치지 않는지 확인합니다. Occluder는 깊이 가림 처리를 돕습니다. 보이지 않거나 귀·볼·목이 잘리면 크기와 배치를 조정해야 합니다.
6. Preview에서 고개 회전·숙임·가까이/멀리 이동을 확인합니다. 카메라 권한을 받기 전 녹화된 테스트 소스나 Editor의 제공 소스를 사용할 수 있습니다. 실제 테스트 촬영은 사용자의 동의와 환경에 맞춰 진행하세요.
7. 테스트 앱에서 Camera Kit Web 지원과 성능을 확인한 뒤, 정식 Lens Folder에 Publish하고 실제 Lens ID/Group ID를 앱 설정에 연결합니다. 이 폴더에는 Lens ID나 실행 가능한 Lens가 없습니다.

Face/Head Binding이 지원된다는 사실이 이 특정 메시의 착용 품질이나 헤어 시뮬레이션의 완성을 보장하지는 않습니다. [공식 Head Attached 3D Objects](https://docs.lensstudio.com/develop/capabilities/ar/face/head-attached-3d-objects), [OBJ Import](https://docs.lensstudio.com/develop/foundation/lens-studio-workflow/assets-pipeline/obj-3d-object-import), [3D Object Export](https://docs.lensstudio.com/develop/foundation/lens-studio-workflow/assets-pipeline/3d-object-export), [cm 제작 단위 안내](https://docs.lensstudio.com/develop/foundation/lens-studio-workflow/assets-pipeline/cinema-4d-3d-object-export)를 참고하세요.

## 별도 브라우저 추적 / Web3D를 선택할 때

OBJ/MTL을 지원하는 로더로 가져오거나 glTF로 변환한 다음, 추적 결과로 갱신하는 머리 transform의 자식으로 배치합니다. 이때 Lens Studio의 Head Binding 컴포넌트를 가져오는 것이 아니라, 선택한 추적 라이브러리의 머리 위치·회전·크기와 렌더러의 좌표 규약을 직접 맞춰야 합니다. 카메라 영상의 비율, 미리보기 거울 처리, 투영, 길이 단위, 행렬 방향도 일치시켜야 합니다.

깊이 전용 얼굴 메시 등으로 가림 처리를 별도로 구현하고, 원래 머리카락 제거가 필요하면 분할·마스킹·복원 방식을 추가해야 합니다. 해당 추적·렌더링 코드, 모델, 제거 파이프라인은 이 폴더에 구현되어 있지 않습니다. 사용할 추적 모델과 Web3D 라이브러리의 별도 사용 조건도 선택 시 확인해야 합니다.

## 구현 범위와 미검증 사항

**기존 긴머리 제거·머리 분할·배경 복원은 구현하지 않았습니다.** 카메라에 보이는 원래 긴머리는 단발 메시 바깥에 그대로 남을 수 있습니다. Face Occluder는 원본 카메라 영상의 머리카락을 지우는 기능이 아닙니다. 실제 단발 가상체험에는 별도의 검증된 분할/제거/복원 방식이나 착용 조건이 필요합니다.

얼굴/두상 자동 맞춤, 귀·목의 정확한 가림, 사실적 헤어 셰이딩, 물리 움직임, 개별 모질 반영, 장치별 추적 안정성도 구현하지 않았습니다. Lens Studio에서 Import·재질·좌표·사람별 착용감과 Camera Kit 실제 전달을 아직 검증하지 않았습니다. 유효한 면 인덱스와 비퇴화 삼각형 검사는 해부학적 적합성이나 메시 자기 교차 검사와 다릅니다.

## 재생성과 기하 검사

Node.js 20 이상에서 이 폴더를 작업 위치로 삼아 실행합니다.

```powershell
node generate-bob.mjs
```

생성기는 이 폴더의 OBJ, MTL, `geometry-validation.json`만 덮어씁니다. 네트워크, 계정, 키, 앱 설정 파일을 사용하지 않습니다. 유한 좌표, 면 인덱스 범위·중복, 삼각형 면적, UV 범위, 닫힌 셸의 모서리 공유 수와 방향을 검사합니다. 실행 가능한 Lens나 퍼블리시 결과는 생성하지 않습니다.

공식 문서 확인일: 2026-12-24.
