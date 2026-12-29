# 룩봄 v16 · qualified temporal 후보 소스

이 문서는 공유 소스의 후보 staging 기록입니다. Helper는 commit/push/배포를 하지 않았습니다. 기존 v15 current·협업·lens 문서를 보존합니다.

- Native source: 78b6fc19f9fafa4975666a4a7d6195bf33775268
- Shared baseline: 268a6c04bb8b3f36d175ad248c25513bfd914153
- Saved candidate: saved16 / appgprj_6b319b755f4481919ecbe6244311e6c3~appgver_cac01bca8d508191b9b2090d08a2bd8e (저장은 live 배포가 아닙니다)
- 보존된 기존 live 기록: v15 (원격 live 조회는 하지 않습니다)
- v16 배포 보고: pending; deployment ID: null
- Production module SHA256: 1bc9423f598f3cbaebe333a6df7e5c09b6216c236c4ba75a684f350e32f8f259
- Supplemental helper SHA256: 85e7acd6e8975df0bc9f53d79d1571b550f0b0f280f64ac1cd4566fbc153f7b5
- Portable test SHA256: 1af41a561ea7e33ce5f2fe5e724038375f4de4f387fb1a7840989adb7aaf0bd1
- Checks: operator-provided-not-executed-by-stager; CI: not-provided

[구조화 후보 상태](LOOKBOM_v16_temporal_candidate_status.json)와 [소스 manifest](SOURCE_MANIFEST.json)를 확인하세요. 기본은 deploy pending입니다. Saved16, 기존 live15와 실제 배포 성공을 구분하며 성공 표시는 exact source-bound operator proof가 있을 때만 가능합니다. 도구 자체가 원격 CI·서비스를 검증한 것은 아닙니다.

변경은 기존 direct 무효화를 유지한 채 8-connected changed cue가 3개 이상인 경우 Chebyshev 4칸 이내의 현재 eligible·known cache evidence만 추가 폐기하는 범위입니다. RGB·관측 BG write·TTL·confidence·writable·보호 기준과 donor 색은 보존합니다. Whole-component reach4 및 ungated ablation은 포함하지 않습니다.

동일 인물의 학습·held 입력에 대한 제한적 evidence이며 held wrong-donor 31 sample-pixels가 남았습니다. 새 donor 생성, 완전한 머리 제거, 자연스러움·실폰 품질 승인이나 속도 보증을 뜻하지 않습니다. Abstention이면 원래 머리가 남을 수 있고 Canvas causal calibration은 null입니다. B optics/groom·새 자산은 포함하지 않습니다.

실제 배포·공동 소스 commit·Linux CI를 확인한 뒤 root가 별도 metadata 단계에서 current 안내를 갱신합니다. v15 기록은 역사로 보존합니다.
