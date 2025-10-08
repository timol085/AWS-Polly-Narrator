const {
  PollyClient,
  SynthesizeSpeechCommand,
} = require("@aws-sdk/client-polly");
const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");

const pollyClient = new PollyClient({
  region: process.env.AWS_REGION || "eu-west-1",
});
const s3Client = new S3Client({
  region: process.env.AWS_REGION || "eu-west-1",
});

exports.handler = async (event) => {
  try {
    // Handle API Gateway payloads too
    const payload =
      typeof event?.body === "string" ? JSON.parse(event.body) : event;
    const text = payload?.text;
    if (!text) {
      return {
        statusCode: 400,
        body: JSON.stringify({ message: "Missing 'text'." }),
      };
    }

    const pollyParams = { Text: text, OutputFormat: "mp3", VoiceId: "Matthew" };
    const synthesizeCommand = new SynthesizeSpeechCommand(pollyParams);
    const pollyResponse = await pollyClient.send(synthesizeCommand);

    if (!pollyResponse.AudioStream)
      throw new Error("Polly did not return audio data.");

    const audioBuffer = await streamToBuffer(pollyResponse.AudioStream);

    const key = `audio-${Date.now()}.mp3`;
    const putParams = {
      Bucket: process.env.BUCKET_NAME || "pollyaudio-files-storage",
      Key: key,
      Body: audioBuffer,
      ContentType: "audio/mpeg",
      ContentLength: audioBuffer.length,
    };
    await s3Client.send(new PutObjectCommand(putParams));

    return {
      statusCode: 200,
      body: JSON.stringify({ message: `Audio stored as ${key}`, key }),
      headers: { "Content-Type": "application/json" },
    };
  } catch (error) {
    console.error("Error:", error);
    return {
      statusCode: 500,
      body: JSON.stringify({
        message: "Internal server error",
        error: error.message,
      }),
    };
  }
};

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream)
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}
