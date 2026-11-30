import { OwnerFeedbackForm } from '@/components/OwnerFeedbackForm';
export default function OwnerReviewPage() {
  return (
    <>
      <section className="pageIntro">
        <p className="eyebrow">OWNER PREVIEW</p>
        <h1>Review Fatu’s Kitchen before launch</h1>
        <p>
          Sample link: <strong>https://preview.fatukitchens.com/owner-review?release=v1.7.1</strong>
        </p>
      </section>
      <OwnerFeedbackForm />
    </>
  );
}
