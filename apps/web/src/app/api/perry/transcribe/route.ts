
import { auth } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";


const OPENROUTER_URL =
  "https://openrouter.ai/api/v1/audio/transcriptions";

export async function POST(request: NextRequest) {
  // 1. Authenticate the user
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.json(
      { error: "Sign in required" },
      { status: 401 }
    );
  }

  // 2. Read the OpenRouter API key
  const key = process.env.OPENROUTER_API_KEY;

  if (!key) {
    return NextResponse.json(
      {
        error:
          "OPENROUTER_API_KEY is not configured",
      },
      { status: 503 }
    );
  }

  try {
    // 3. Read the browser's audio recording
    const form = await request.formData();
    const audio = form.get("audio");

    if (
      !(audio instanceof File) ||
      audio.size < 1000 ||
      audio.size > 8_000_000 ||
      !audio.type.startsWith("audio/")
    ) {
      return NextResponse.json(
        { error: "Invalid audio recording" },
        { status: 400 }
      );
    }

    // 4. Determine the actual audio format
    const mime = audio.type.toLowerCase();

    let format: string;

    if (mime.includes("webm")) {
      format = "webm";
    } else if (
      mime.includes("mp4") ||
      mime.includes("m4a")
    ) {
      format = "m4a";
    } else if (mime.includes("ogg")) {
      format = "ogg";
    } else if (mime.includes("wav")) {
      format = "wav";
    } else if (
      mime.includes("mpeg") ||
      mime.includes("mp3")
    ) {
      format = "mp3";
    } else {
      return NextResponse.json(
        {
          error:
            "Unsupported audio format",
        },
        { status: 400 }
      );
    }

    // 5. Convert audio to base64
    const audioBuffer = Buffer.from(
      await audio.arrayBuffer()
    );

    const audioBase64 =
      audioBuffer.toString("base64");

    // 6. Send audio to OpenRouter Whisper
    const upstream = await fetch(
      OPENROUTER_URL,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model:
            process.env.PERRY_TRANSCRIBE_MODEL ??
            "openai/whisper-large-v3",

          input_audio: {
            data: audioBase64,
            format,
          },

          language: "en",
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      }
    );

    if (!upstream.ok) {
      const details = await upstream.text();

      console.error(
        "OpenRouter transcription failed:",
        upstream.status,
        details.slice(0, 500)
      );

      return NextResponse.json(
        {
          error:
            `Audio transcription failed (${upstream.status})`,
        },
        { status: 502 }
      );
    }

    // 7. Return transcribed text to Perry
    const result = (await upstream.json()) as {
      text?: string;
    };

    const transcript =
      typeof result.text === "string"
        ? result.text.trim().slice(0, 1000)
        : "";

    if (!transcript) {
      return NextResponse.json(
        {
          error:
            "No speech detected. Please try again.",
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      text: transcript,
    });
  } catch (error) {
    console.error(
      "Perry transcription error:",
      error instanceof Error
        ? error.message
        : "Unknown error"
    );

    return NextResponse.json(
      {
        error:
          "Transcription service unavailable",
      },
      { status: 502 }
    );
  }
}
