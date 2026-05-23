import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  console.warn("GEMINI_API_KEY is not defined. AI features will be limited.");
}

export const ai = new GoogleGenAI({ apiKey: apiKey || '' });

export const MODELS = {
  text: "gemini-3.5-flash",
  vision: "gemini-3.5-flash",
  pro: "gemini-3.1-pro-preview"
};

export async function analyzeMedicalReport(imageBase64: string, mimeType: string) {
  try {
    const prompt = `As a medical report analyzer, extract and analyze the data from this medical document.
    1. Detect if it's an X-ray, MRI, Blood report, or Prescription.
    2. Extract any abnormal values.
    3. Highlight critical findings.
    4. Assign a Risk Level: Low, Medium, High, or Critical.
    5. Provide a summary in simple language for a non-medical user.
    6. Suggest healthy habits and foods to avoid based on the findings.
    
    Format your response as a JSON object with the following structure:
    {
      "reportType": string,
      "summary": string,
      "riskLevel": "low" | "medium" | "high" | "critical",
      "abnormalValues": string[],
      "suggestions": string[],
      "foodsToAvoid": string[],
      "doctorAdvice": string
    }
    
    IMPORTANT: End with a clear disclaimer: "This analysis is for guidance only and does not replace a professional medical consultation."`;

    const response = await ai.models.generateContent({
      model: MODELS.vision,
      contents: {
        parts: [
          {
            inlineData: {
              data: imageBase64,
              mimeType: mimeType
            }
          },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json"
      }
    });

    return JSON.parse(response.text || '{}');
  } catch (error) {
    console.error("AI Analysis Error:", error);
    throw error;
  }
}
