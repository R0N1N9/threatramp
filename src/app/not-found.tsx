import Link from "next/link";
export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-xl font-semibold">Not found</h1>
      <p className="mt-2 text-muted">That run or page doesn't exist. <Link className="underline" href="/">Go home</Link>.</p>
    </div>
  );
}
