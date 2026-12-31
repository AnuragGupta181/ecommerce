import imageLoader, { BLOB_HOST } from "@/lib/image-loader";

describe("image loader", () => {
  it("sends photos in our Blob store through Vercel's optimizer", () => {
    expect(imageLoader({ src: `https://${BLOB_HOST}/products/launch/apple.webp`, width: 640 })).toBe(
      `/_next/image?url=https%3A%2F%2F${BLOB_HOST}%2Fproducts%2Flaunch%2Fapple.webp&w=640&q=75`,
    );
  });

  it("does not optimize another Blob store or a look-alike host", () => {
    expect(imageLoader({ src: "https://other.public.blob.vercel-storage.com/a.webp", width: 64 })).toBe("https://other.public.blob.vercel-storage.com/a.webp?w=64");
    expect(imageLoader({ src: `https://${BLOB_HOST}.evil.test/a.webp`, width: 64 })).toBe(`https://${BLOB_HOST}.evil.test/a.webp?w=64`);
  });

  it("asks Cloudinary for a resized, compressed photo", () => {
    expect(imageLoader({ src: "https://res.cloudinary.com/grolo/image/upload/v17/products/atta.jpg", width: 640 })).toBe(
      "https://res.cloudinary.com/grolo/image/upload/f_auto,c_limit,w_640,q_auto/v17/products/atta.jpg",
    );
  });

  it("passes an explicit quality through", () => {
    expect(imageLoader({ src: "https://res.cloudinary.com/grolo/image/upload/a.png", width: 96, quality: 60 })).toBe(
      "https://res.cloudinary.com/grolo/image/upload/f_auto,c_limit,w_96,q_60/a.png",
    );
  });

  it("serves other images unchanged apart from a width marker", () => {
    expect(imageLoader({ src: "/_next/static/media/logo.png", width: 256 })).toBe("/_next/static/media/logo.png?w=256");
    expect(imageLoader({ src: "http://localhost:4000/uploads/a.jpg?v=2", width: 128 })).toBe("http://localhost:4000/uploads/a.jpg?v=2&w=128");
  });

  it("does not treat a Cloudinary video or a look-alike host as a photo", () => {
    expect(imageLoader({ src: "https://res.cloudinary.com/grolo/video/upload/clip.mp4", width: 64 })).toBe(
      "https://res.cloudinary.com/grolo/video/upload/clip.mp4?w=64",
    );
    expect(imageLoader({ src: "https://res.cloudinary.com.evil.test/x/image/upload/a.jpg", width: 64 })).toBe(
      "https://res.cloudinary.com.evil.test/x/image/upload/a.jpg?w=64",
    );
  });
});
