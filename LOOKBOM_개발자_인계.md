# 룩봄 개발자 인계 · v10

[모바일 전용](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/mobile.html#customer) · [일반 앱·매장](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site) · [공동소스](https://github.com/KHANABBA/lookbom)

Site source: 4bb11e7c592ed58784f48ed86d240ddaa255d747
공동소스기능커밋: f2628e438861df2b6aba5218c4e15abcdd2416f2
배포성공: appgdep_6b323b1dbea08191872b40fd5266422e

## v10 권한 요청 개선

버튼을누르면getUserMedia권한요청부터실행하고그다음무거운모델을준비합니다. driver.startupStage permission/models/video로구분하고권한/재생/policy오류도분리합니다. 첫모델12초후허용창이나오던문제를고쳤습니다. 권한차단/모델실패/취소/늦은스트림과엔진반환/재시작의정리를검증했습니다.

137개검사·구문·빌드통과. 실제Chrome159헤드리스에서permissionfixture97ms→modelinit126ms/6스타일/촬영/종료성공. 실제폰permission팝업과OS설정변경을증명하지않습니다. 도움말과주소복사를표시하며앱내브라우저/OS정책을우회하지않습니다.

사용자스크린샷은사진AI의API선불크레딧소진으로확인됐습니다. 기존문구대기진단을이결론으로정정합니다. 키재생성/자동충전/유료재시도는없고사진AI잔액확인은사용자가필요합니다. 실시간기능에는API토큰/잔액이필요없습니다.

[권한안내](https://drive.google.com/file/d/1b938-rT3HBH4_iJIA93v1Ko6C7oJIwqj/view) · [새헤드리스증거](https://drive.google.com/file/d/1lqk8qT0gyW75EHeuPDn90pSkePHdJqIc/view)

## 구성과 실행

Node24에서 LOOKBOM_interactive 디렉터리의 npm ci → npm run check → npm test → npm run build → npm start. 기본실시간provider는lookbom-web-ar이며API키·로그인없이동작합니다. 사진AI(OpenAI합성/분석/상담)는서버키·크레딧·인증·전송동의가필요합니다. 키·토큰·.env.local·설치의존성을공유하지마세요.

실시간6스타일·기존머리부분정리·정면중심2.5D표현은v6기반이며자연스러운모발/모든회전/기존머리완전제거/실제스마트폰성능은미검증입니다. v7는AI없이사진카드,원선택보존제안과상호확정,희망일/이력/5모질,메모UI분리,시술기록. v8는mobile.html/CSS/QR/manifest와모바일로그인복귀. v9는WebAR/Snap체험사진을서버AI와구분하는안내교정입니다.

## 이전 v9 검증 (참고)

131개검사·구문·빌드통과. 실제Chrome159헤드리스에서토큰없는configuration,실제MediaPipe1.5/Three0.188초기화,합성영상얼굴/자세감지,6스타일렌더,원본토글,720×960동일프레임촬영,트랙종료통과. 실제드라이버/엔진/예시의Git대조SHA를기록했습니다. 보안우회·카메라권한·유료API는없었습니다. 상세는 tools/browser-qa/evidence/headless-v8.json.

이전v9실행의토큰오류미재현상태는위스크린샷진단으로정정합니다. 새권한우선순서에서연결된데스크톱의camera_missing을모델초기화전에즉시확인했습니다. 실제휴대폰에서설정변경후허용/촬영을재확인해야합니다.

## 인계와 저장

[Drive현재버전](https://drive.google.com/drive/folders/15Uno9p866TSjjMLqVd84oiPxxgpmkSmU) · [팀원제출](https://drive.google.com/drive/folders/1tiEbC3L1qUdEucxs1UJEtG_JXoGlIPrD) · [검토기록](https://drive.google.com/drive/folders/1jaFJA389iRvrASdie-o_d56QlXP-vhK_)

30분마다새제출·변경버전을검토/개선/테스트/배포합니다. 이PC와Codex가사용가능해야합니다. 원본/기존로컬경로는유지하며G:연결불가시연결된Drive로검증한복사본을보관합니다. 동일브라우저의localStorage/IndexedDB연결이며실제외부매장메시지·예약·OTP·다른기기동기화는없습니다. 공유HTML카드의파일수신자동검증은도구timeout으로미완료입니다.
