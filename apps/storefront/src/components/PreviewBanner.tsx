export function PreviewBanner() {
  if (process.env.NEXT_PUBLIC_APP_ENVIRONMENT !== 'preview') return null;
  return (
    <div className="previewBanner" role="status">
      <strong>OWNER PREVIEW — TEST MODE</strong>
      <span>
        No card will be charged. Orders and kitchen tickets created here stay in the isolated preview
        environment.
      </span>
    </div>
  );
}
