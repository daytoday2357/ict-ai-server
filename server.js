const express = require('express');
const cors = require('cors');
const fetch = (...args) => import('node-fetch').then(({default: f}) => f(...args));

const app = express();
const PORT = process.env.PORT || 3000;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '20mb' }));

// 헬스체크
app.get('/', (req, res) => {
  res.json({ status: 'ICT Chart AI Server Running' });
});

// 분석 API
app.post('/analyze', async (req, res) => {
  if (!ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'API 키가 서버에 설정되지 않았습니다.' });
  }

  try {
    const { imageBase64, imageType, market, tf, symbol, checks } = req.body;

    if (!imageBase64) {
      return res.status(400).json({ error: '이미지가 없습니다.' });
    }

    const prompt = `당신은 ICT(Inner Circle Trader) 트레이딩 전문 AI 분석가입니다.
업로드된 차트 이미지를 보고 반드시 아래 JSON 형식으로만 응답하세요. 코드블록, 설명, 그 어떤 추가 텍스트도 포함하지 마세요.

마켓: ${market} | 타임프레임: ${tf} | 심볼: ${symbol || '미지정'}
분석 항목: ${(checks || []).join(', ')}

{
  "signal": "매수" 또는 "매도" 또는 "관망",
  "confidence": 0~100,
  "entry": "진입 가격 또는 범위",
  "stopLoss": "손절가",
  "takeProfit1": "1차 익절가",
  "takeProfit2": "2차 익절가",
  "riskReward": "리스크:리워드 (예: 1:2.5)",
  "structure": "시장 구조 1문장 요약",
  "ictPatterns": ["패턴1","패턴2","패턴3"],
  "narrative": "ICT 근거 상세 분석 (한국어, 3~5문장)",
  "warning": "무효화 조건 또는 주의사항 (1문장)"
}`;

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        messages: [{
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: imageType || 'image/jpeg',
                data: imageBase64
              }
            },
            { type: 'text', text: prompt }
          ]
        }]
      })
    });

    if (!response.ok) {
      const err = await response.json();
      return res.status(response.status).json({ error: err.error?.message || '분석 오류' });
    }

    const data = await response.json();
    const text = (data.content || []).map(i => i.text || '').join('');
    const clean = text.replace(/```json|```/g, '').trim();

    let result;
    try {
      result = JSON.parse(clean);
    } catch {
      result = {
        signal: '관망', confidence: 40,
        entry: '판독 불가', stopLoss: '—', takeProfit1: '—', takeProfit2: '—',
        riskReward: '—', structure: '이미지에서 패턴을 명확히 인식하지 못했습니다.',
        ictPatterns: ['재업로드 필요'],
        narrative: '차트 이미지를 더 선명하게 캡처 후 다시 시도해주세요.',
        warning: '고해상도 이미지 업로드 권장'
      };
    }

    res.json(result);

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '서버 오류: ' + err.message });
  }
});

app.listen(PORT, () => {
  console.log(`ICT AI Server running on port ${PORT}`);
});
