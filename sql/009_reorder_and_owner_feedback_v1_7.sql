BEGIN;

CREATE TABLE IF NOT EXISTS owner_preview_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_release text NOT NULL DEFAULT 'v1.7.1',
  reviewer_name text NOT NULL,
  overall_rating smallint NOT NULL CHECK (overall_rating BETWEEN 1 AND 5),
  review_areas jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(review_areas)='array'),
  what_works text,
  changes_requested text,
  additions_requested text,
  priority text NOT NULL CHECK (priority IN ('LOW','MEDIUM','HIGH','LAUNCH_BLOCKER')),
  launch_recommendation text NOT NULL CHECK (launch_recommendation IN ('READY','READY_WITH_MINOR_CHANGES','REVIEW_AGAIN','NOT_READY')),
  page_url text,
  workflow_status text NOT NULL DEFAULT 'NEW' CHECK (workflow_status IN ('NEW','REVIEWED','PLANNED','COMPLETED','DECLINED')),
  staff_notes text,
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS owner_preview_feedback_queue_idx
  ON owner_preview_feedback(workflow_status,priority,created_at DESC);

DROP TRIGGER IF EXISTS owner_preview_feedback_updated_at ON owner_preview_feedback;
CREATE TRIGGER owner_preview_feedback_updated_at BEFORE UPDATE ON owner_preview_feedback
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
