# LOOKBOM 단발 CoreService 제작 플러그인

Lens Studio 내부의 공식 Editor API로 기본 프로젝트를 만들고, **오리지널 `lookbom_bob.obj`/MTL**을 가져와 Head Binding 아래에 배치하는 최소 제작 플러그인입니다. 사용자 PC에 설치하거나 실행하지 않습니다. 승인된 임시 클라우드 환경에서의 실행을 위한 소스입니다.

실제 Lens Studio/CLI에서 아직 검증하지 않았습니다. `.lns`/`.spk` 전체 Lens 내보내기, 계정 로그인, Lens Folder 발행, 앱의 Lens ID 연결은 구현하지 않았습니다. 이 폴더에는 Lens Studio 프로젝트 파일을 직접 꾸며서 넣지 않았습니다.

## 실행 설정

CI가 `authoring.config.example.json`을 복사해 **플러그인 main.js와 같은 폴더의 `authoring.config.json`**을 생성합니다. JSON의 경로를 해당 runner의 절대 경로로 바꾸고 `enabled`를 `true`로 설정합니다. 플러그인은 Node.js, `process.env`, `.env`, 토큰, 네트워크, 계정 저장소를 사용하지 않습니다.

| 키 | 의미 |
| --- | --- |
| `enabled` | `true`일 때만 기본 프로젝트로 전환하여 제작. 예제는 비활성화 상태 |
| `assetObjPath` | 오리지널 `lookbom_bob.obj`의 절대 경로. 같은 위치의 `lookbom_bob.mtl`도 필요 |
| `outputProjectPath` | Editor가 생성할 `.esproj` 또는 `.lsproj` 절대 경로 |
| `reportPath` | 출력 프로젝트 폴더 안의 JSON 상태 파일. 비밀 값은 넣지 않음 |
| `allowOverwrite` | 기존 출력 프로젝트가 있으면 기본적으로 중단. `true`는 동일 출력의 덮어쓰기를 허용 |
| `requireOccluder` | 기본 `true`. 깊이 가림용 셰이더를 가져오지 못하면 중단 |
| `checkTypeScript` | 기본 `true`. 공식 컴파일 API로 스크립트 오류 수만 검사. 전체 Lens 빌드와 다름 |
| `timeoutMs` | 기본 프로젝트 로드와 프로젝트 저장 확인 시간, 1–120초 |
| `modelTransform` | Head Binding 기준 cm 위치, Euler 회전, 스케일. 착용감은 실제 검증 필요 |

플러그인 로딩/권한/CLI 호출 명령은 실제 공식 바이너리의 `--help` 결과에 맞춰 CI에서 연결해야 합니다. `module.json`의 `filesystem` 권한이 필요하며, 이를 비대화식으로 승인하는 공식 방법은 해당 실행 환경에서 별도 확인해야 합니다. 플러그인은 이를 우회하지 않습니다. **활성화하면 현재 Editor 프로젝트를 새 기본 프로젝트로 교체하므로, 임시 클라우드 실행에서만 사용합니다.**

## 수행하는 작업

1. `IModel.setDefaultProject()`를 호출하고 `onProjectChanged`로 로드를 기다립니다. 기본 카메라와 배경/렌더 타깃을 보존합니다. 기본 프로젝트에 카메라가 없으면 임의 파이프라인을 만들어 성공으로 표시하지 않고 중단합니다.
2. `TargetPlatform.Snapchat`과 `LensClientCompatibility.CameraKit`, `Web`을 설정합니다. Editor API에 없는 `TargetPlatform.CameraKit`을 꾸며내지 않습니다. 활성 카메라는 `Front`입니다. 호환 플래그 설정이 실제 Camera Kit 호환성 검증을 대신하지는 않습니다.
3. 공식 `SourcePath`, `importExternalFileAsync(..., ResultType.Packed)`를 사용합니다. `ImportResult.primary`/`files[].assets`에서 실제 `ObjectPrefab`이 나왔는지 확인합니다.
4. `Head` 컴포넌트에 `faceIndex=0`, `attachmentPoint=HeadCenter`를 지정하고, **`scene.instantiatePrefab(prefab, parent)`**으로 단발을 `LOOKBOM_BobFit` 자식으로 배치합니다. 임의의 `instantiatePrefab` 서명을 사용하지 않습니다.
5. 같은 OBJ/MTL 가져오기에서 생성된 머티리얼이 참조하는 실제 `Pass` 에셋을 재사용하여 **독립적인** 깊이 전용 Material/PassInfo를 만듭니다. 원래 단발 재질의 PassInfo는 수정하지 않습니다. `colorMask=(false,false,false,false)`, `depthTest=true`, `depthWrite=true`, `twoSided=true`를 설정합니다.
6. `FaceMesh`의 face/eyes/mouth/ears/skull geometry와 faceIndex 0을 켜고 Head Binding 아래 Mesh Visual에 연결합니다. `renderOrder=-100`으로 깊이를 먼저 기록합니다. 셰이더 Pass를 찾지 못하거나 Editor API가 지원되지 않으면 기본적으로 중단합니다.
7. 설정에 따라 TypeScript 검사 후 `Project.saveTo()`를 호출합니다. 출력 파일 존재 확인과 JSON 상태 보고까지만 수행합니다. 상태 `project_created_runtime_unverified`는 착용·추적·발행 성공을 의미하지 않습니다.

## 검증 범위

이 코드는 공식 API 문서와 대조한 제작 소스입니다. 정적 구문 검사와 mock Editor 단위 검사는 실제 Lens Studio import/렌더 검증을 대신하지 않습니다. MTL 자동 변환, Pass 재사용의 실제 셰이더 호환성, 머리와 FaceMesh의 크기·축 정렬, 카메라 출력·추적·모바일 성능은 클라우드 Editor와 실제 기기에서 확인해야 합니다.

리포지터리 루트에서 아래 검사 명령을 실행할 수 있습니다. mock 검사는 비활성화 시 프로젝트 무변경, 실제 메서드 형태의 prefab/head 배치, 깊이 재질의 독립성, 필수 가림 실패 시 성공 표시 방지, 진행 중 stop 취소를 확인합니다. 네트워크·카메라·실제 Lens Studio는 실행하지 않습니다.

```powershell
node --check LOOKBOM_lens_authoring/cloud_plugin/main.js
node --experimental-vm-modules --test LOOKBOM_lens_authoring/cloud_plugin/main.test.mjs
```

FaceMesh 깊이 가림은 **카메라에 남아 있는 원래 긴머리의 제거·배경 복원**을 구현하지 않습니다. `bob`만 제작하며 다른 룩봄 스타일에 같은 모델을 매핑하지 않습니다.

## 공식 근거

- [CoreService와 플러그인 구조](https://docs.lensstudio.com/develop/foundation/lens-studio-workflow/extending-lens-studio/building-plugins)
- [IModel의 기본 프로젝트 생성](https://docs.lensstudio.com/api/editor-scripting/Editor.Model.IModel)
- [AssetManager import](https://docs.lensstudio.com/api/editor-scripting/Editor.Model.AssetManager)
- [Scene.instantiatePrefab / reparentSceneObject](https://docs.lensstudio.com/api/editor-scripting/Editor.Assets.Scene)
- [Head와 정확한 attachmentPoint 속성](https://docs.lensstudio.com/api/editor-scripting/Editor.Components.Head)
- [FaceMesh](https://docs.lensstudio.com/api/editor-scripting/Editor.Assets.FaceMesh), [FaceMesh의 Head Binding 배치](https://docs.lensstudio.com/develop/capabilities/ar/face/face-mesh)
- [Material.addPass](https://docs.lensstudio.com/api/editor-scripting/Editor.Assets.Material), [PassInfo의 깊이/색 쓰기 설정](https://docs.lensstudio.com/api/editor-scripting/Editor.Assets.PassInfo)
- [Camera Kit/Web 호환성 메타데이터](https://docs.lensstudio.com/api/editor-scripting/Editor.Model.LensClientCompatibility)
- [Project.saveTo](https://docs.lensstudio.com/api/editor-scripting/Editor.Model.Project)

공식 문서 확인: 2026-12-24. 실제 CLI 연결은 조사 중인 클라우드 probe 결과를 사용합니다.
