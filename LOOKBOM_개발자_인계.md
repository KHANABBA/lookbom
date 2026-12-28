# 룩봄 개발자 인계 · v9

[모바일 전용](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/mobile.html#customer) · [일반 앱·매장](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site) · [공동소스](https://github.com/KHANABBA/lookbom)

Site source: 4d0dc4f95a950ce1a9dc86ab170f8aa40303e70c
공동소스기능커밋: d1348c4452ef1191b1dfb3a1c00c04ba914c8e83
배포성공: appgdep_6b32373bca68819181e59a040a0b1961

## 구성과 실행

Node24에서 LOOKBOM_interactive 디렉터리의 npm ci → npm run check → npm test → npm run build → npm start. 기본실시간provider는lookbom-web-ar이며API키·로그인없이동작합니다. 사진AI(OpenAI합성/분석/상담)는서버키·크레딧·인증·전송동의가필요합니다. 키·토큰·.env.local·설치의존성을공유하지마세요.

실시간6스타일·기존머리부분정리·정면중심2.5D표현은v6기반이며자연스러운모발/모든회전/기존머리완전제거/실제스마트폰성능은미검증입니다. v7는AI없이사진카드,원선택보존제안과상호확정,희망일/이력/5모질,메모UI분리,시술기록. v8는mobile.html/CSS/QR/manifest와모바일로그인복귀. v9는WebAR/Snap체험사진을서버AI와구분하는안내교정입니다.

## 이번 검증

131개검사·구문·빌드통과. 실제Chrome159헤드리스에서토큰없는configuration,실제MediaPipe1.5/Three0.188초기화,합성영상얼굴/자세감지,6스타일렌더,원본토글,720×960동일프레임촬영,트랙종료통과. 실제드라이버/엔진/예시의Git대조SHA를기록했습니다. 보안우회·카메라권한·유료API는없었습니다. 상세는 tools/browser-qa/evidence/headless-v8.json.

운영직접실행에서는모델초기화후연결된데스크톱의camera_missing을확인했고토큰오류는없었습니다. 사용자가보고한휴대폰토큰오류는아직재현되지않았으며정확한문구가필요합니다. 이번문구교정을해당오류해결로표현하지마세요.

## 인계와 저장

[Drive현재버전](https://drive.google.com/drive/folders/15Uno9p866TSjjMLqVd84oiPxxgpmkSmU) · [팀원제출](https://drive.google.com/drive/folders/1tiEbC3L1qUdEucxs1UJEtG_JXoGlIPrD) · [검토기록](https://drive.google.com/drive/folders/1jaFJA389iRvrASdie-o_d56QlXP-vhK_)

30분마다새제출·변경버전을검토/개선/테스트/배포합니다. 이PC와Codex가사용가능해야합니다. 원본/기존로컬경로는유지하며G:연결불가시연결된Drive로검증한복사본을보관합니다. 동일브라우저의localStorage/IndexedDB연결이며실제외부매장메시지·예약·OTP·다른기기동기화는없습니다. 공유HTML카드의파일수신자동검증은도구timeout으로미완료입니다.
