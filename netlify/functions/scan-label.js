// Netlify Function: /.netlify/functions/scan-label
// Bảo mật API Key qua Environment Variables trên Netlify (GEMINI_API_KEY)
// Chạy trực tiếp trên Node 18+/20+ (không cần npm install hay node_modules)

exports.handler = async function (event) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers, body: "" };
  }

  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: "Chỉ hỗ trợ phương thức POST." })
    };
  }

  // Tùy chọn giới hạn tên miền gọi API nếu cấu hình ALLOWED_ORIGIN trên Netlify
  const allowedOrigin = (process.env.ALLOWED_ORIGIN || "").trim();
  const reqOrigin = (event.headers && (event.headers.origin || event.headers.Origin)) || "";
  if (allowedOrigin && reqOrigin && reqOrigin !== allowedOrigin) {
    return {
      statusCode: 403,
      headers,
      body: JSON.stringify({ error: "Nguồn truy cập không được phép." })
    };
  }

  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return {
      statusCode: 503,
      headers,
      body: JSON.stringify({
        error: "Chưa cấu hình GEMINI_API_KEY trên Netlify. Vui lòng vào Project configuration → Environment variables để thêm khóa API."
      })
    };
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch (e) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ error: "Dữ liệu gửi lên không hợp lệ." })
    };
  }

  const imageBase64 = typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
  const mimeType = typeof body.mimeType === "string" && /^image\/(jpeg|png|webp)$/i.test(body.mimeType)
    ? body.mimeType
    : "image/jpeg";

  if (!imageBase64) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ error: "Thiếu dữ liệu ảnh để phân tích." })
    };
  }

  // Giới hạn dung lượng base64 (~1.5 MB) tránh lạm dụng payload
  if (imageBase64.length > 2000000) {
    return {
      statusCode: 413,
      headers,
      body: JSON.stringify({ error: "Ảnh quá nặng. Vui lòng chọn ảnh nhỏ hơn hoặc chụp lại." })
    };
  }

  const model = (process.env.GEMINI_MODEL || "gemini-4-hydrogen").trim();

  const prompt = [
    "Bạn là trợ lý dược lâm sàng hỗ trợ trích xuất tên thành phần từ ảnh chụp toa thuốc, vỉ thuốc, nhãn thực phẩm bảo vệ sức khỏe (TPBVSK), trà thảo mộc hoặc đơn bài thuốc Y học cổ truyền (YHCT) tại Việt Nam.",
    "Hãy đọc kỹ ảnh và trích xuất TẤT CẢ các tên thuốc tây, dược liệu/thảo mộc và tên bài thuốc YHCT nhìn thấy rõ trên ảnh.",
    "Quy tắc bắt buộc:",
    "1. KHÔNG tự bịa thêm thành phần không có trên ảnh.",
    "2. Với thuốc tây/biệt dược: ghi nguyên tên đọc được vào 'ten_doc_duoc' và tên hoạt chất chuẩn quốc tế (hoặc tên biệt dược phối hợp như Hyzaar, Janumet, Coveram...) vào 'hoat_chat_chuan'.",
    "3. Với dược liệu/thảo mộc: ghi nguyên đoạn chữ trên nhãn vào 'ten_doc_duoc' và tên tiếng Việt thông dụng gọn sạch vào 'ten_chuan_vn' (VD: 'Cao khô lá bạch quả 120mg' -> 'Bạch quả'; 'Chiết xuất dây thìa canh' -> 'Dây thìa canh'; 'Cam thảo' -> 'Cam thảo bắc').",
    "4. Phân tách rõ bài thuốc YHCT (VD: Ngũ tích tán, Cát căn cầm liên thang, Tân Lực Đạt...) vào mảng 'bai_thuoc_yhct', không gộp chung vào dược liệu đơn.",
    "5. Chỉ trả về đúng một đối tượng JSON hợp lệ theo mẫu sau, không thêm văn bản hay markdown bao quanh:",
    "{",
    '  "thuoc_tay": [ { "ten_doc_duoc": "", "hoat_chat_chuan": "" } ],',
    '  "duoc_lieu": [ { "ten_doc_duoc": "", "ten_chuan_vn": "" } ],',
    '  "bai_thuoc_yhct": [ "" ],',
    '  "do_ro_anh": "tot | trung_binh | mo",',
    '  "ghi_chu": "Cảnh báo ngắn gọn bằng tiếng Việt nếu ảnh mờ, chói sáng, thiếu góc hoặc không đọc thấy tên thuốc/dược liệu"' ,
    "}"
  ].join("\n");

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mimeType, data: imageBase64 } }
            ]
          }
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.1
        }
      })
    });

    const data = await resp.json().catch(() => ({}));

    if (!resp.ok) {
      const apiMsg = (data && data.error && data.error.message) || "";
      if (resp.status === 400 || resp.status === 401 || resp.status === 403) {
        return {
          statusCode: 502,
          headers,
          body: JSON.stringify({
            error: "API Key không hợp lệ hoặc chưa được bật quyền truy cập Gemini API. Vui lòng kiểm tra lại GEMINI_API_KEY trên Netlify."
          })
        };
      }
      if (resp.status === 429) {
        return {
          statusCode: 429,
          headers,
          body: JSON.stringify({
            error: "Hệ thống quét AI đang chạm giới hạn lượt gọi miễn phí trong phút này. Vui lòng chờ 30–60 giây rồi thử lại."
          })
        };
      }
      return {
        statusCode: 502,
        headers,
        body: JSON.stringify({
          error: "Không thể gọi dịch vụ nhận diện ảnh lúc này." + (apiMsg ? " (" + apiMsg.slice(0, 120) + ")" : "")
        })
      };
    }

    let rawText =
      (data &&
        data.candidates &&
        data.candidates[0] &&
        data.candidates[0].content &&
        data.candidates[0].content.parts &&
        data.candidates[0].content.parts[0] &&
        data.candidates[0].content.parts[0].text) ||
      "{}";

    rawText = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (e) {
      parsed = {
        thuoc_tay: [],
        duoc_lieu: [],
        bai_thuoc_yhct: [],
        do_ro_anh: "mo",
        ghi_chu: "Không đọc được danh sách thành phần rõ ràng từ ảnh. Vui lòng chụp lại gần hơn và đủ ánh sáng."
      };
    }

    const safeOut = {
      thuoc_tay: Array.isArray(parsed.thuoc_tay) ? parsed.thuoc_tay.filter(Boolean) : [],
      duoc_lieu: Array.isArray(parsed.duoc_lieu) ? parsed.duoc_lieu.filter(Boolean) : [],
      bai_thuoc_yhct: Array.isArray(parsed.bai_thuoc_yhct) ? parsed.bai_thuoc_yhct.filter(Boolean) : [],
      do_ro_anh: ["tot", "trung_binh", "mo"].includes(parsed.do_ro_anh) ? parsed.do_ro_anh : "trung_binh",
      ghi_chu: typeof parsed.ghi_chu === "string" ? parsed.ghi_chu.trim() : ""
    };

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(safeOut)
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: "Lỗi kết nối máy chủ khi xử lý ảnh. Vui lòng thử lại." })
    };
  }
};
