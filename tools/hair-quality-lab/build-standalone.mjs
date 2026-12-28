/** Deterministic single-file offline build; no package installation or network. */
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
const root=dirname(fileURLToPath(import.meta.url));
// Git core.autocrlf may check these sources out with CRLF on Windows. Hash and
// inline one canonical LF byte sequence on every platform; browsers normalize
// HTML line endings before checking inline CSP hashes as well.
const [html,css,metrics,lab]=(await Promise.all(['index.html','lab.css','metrics.mjs','lab.mjs'].map(name=>readFile(resolve(root,name),'utf8')))).map(text=>text.replace(/\r\n?/g,'\n'));
const code=metrics.replaceAll('export function ','function ').replaceAll('export const ','const ')+'\n'+lab.replace(/^import[^\n]*\n/,'');
if(/<\/script/i.test(code)||/<\/style/i.test(css)||/^import\s/m.test(code)||/^export\s/m.test(code))throw Error('Unsafe or unresolved inline module');
const hash=value=>createHash('sha256').update(value).digest('base64');
const styleTag='<style>'+css+'</style>',scriptTag='<script type="module">'+code+'</script>';
const csp=`default-src 'none'; style-src 'sha256-${hash(css)}'; script-src 'sha256-${hash(code)}'; img-src blob: data:; connect-src 'none'; font-src 'none'; base-uri 'none'; form-action 'none'`;
const help='<details><summary>이 파일의 사용 범위·측정값 안내</summary><p>이 파일은 외부 파일이나 인터넷 없이 동작하는 2D 합성 실험입니다. 실제 룩봄 엔진·카메라·AI 모델·개인 얼굴을 사용하지 않습니다.</p><p>왼쪽은 의도적으로 넣은 지연 180ms·크기 1.12배·위치 -12px·가림 미적용 조건입니다. 현재 룩봄의 측정값이 아닙니다. 오른쪽 설정은 알려진 합성 포즈에 직접 적용합니다.</p><p>기존 머리 잔여율·얼굴 침범율은 160×200 정답 마스크와 알파 임계값20으로 계산합니다. 기준점 오차는 합성 정답 포즈 대비 거리이며, 에지 MAE는 반투명 경계 알파의 차이입니다. 피부·모발 RGB의 자연스러움, 실제 카메라 추론 정확도, 스마트폰 FPS는 평가하지 않습니다.</p><p>정답 clean plate는 가려진 피부·옷·배경까지 알고 있는 합성 시험 전용 상한선입니다. 실제 카메라에는 이 정보가 없습니다. 부분 정리는 단색 덧칠에 불과하므로 잔여율만 줄어도 실제 복원 성공이 아닙니다.</p><p>자율 실행은 6스타일 × 5장면 × 5시각, 총150프레임을 처리별로 측정합니다. JSON은 모든 조건과 한계를 포함합니다. PNG·JSON 버튼은 다운로드를 요청하며 파일 수신은 브라우저에서 확인하세요. 자동 업로드·외부 API 요청·개인 사진 저장은 없습니다.</p><p>실제 품질 판단에는 동일 동영상의 실제 엔진 replay, 정답 마스크 평가, 동의 받은 성인 얼굴의 블라인드 비교와 스마트폰 장시간 검증이 별도로 필요합니다. 이 파일은 자연스러움 합격이나 실서비스 완성을 판정하지 않습니다.</p></details>';
const result=html.replace('<link rel="stylesheet" href="lab.css">',styleTag).replace('<script type="module" src="lab.mjs"></script>',scriptTag).replace(/(<meta http-equiv="Content-Security-Policy" content=")[^"]*(">)/,(_,before,after)=>before+csp+after).replace('<a href="README.md">실행 범위와 검증 계획 읽기 ↗</a>',help);
await writeFile(resolve(root,'standalone.html'),result,'utf8');
process.stdout.write(JSON.stringify({file:resolve(root,'standalone.html'),bytes:Buffer.byteLength(result),sha256:createHash('sha256').update(result).digest('hex'),externalDependencies:0,productionRenderer:false})+'\n');
