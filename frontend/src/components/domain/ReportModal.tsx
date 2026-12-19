import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Textarea } from '../ui/Input';
import { api } from '../../services/api';

const REASONS = [
  'Spam or misleading content',
  'Harassment',
  'Unsafe content',
  'Other',
];

export function ReportModal({
  open,
  onClose,
  targetType,
  targetId,
  communityId,
}: {
  open: boolean;
  onClose: () => void;
  targetType: 'post' | 'comment' | 'user' | 'resource';
  targetId: number;
  communityId?: number | null;
}) {
  const [reason, setReason] = useState(REASONS[0]);
  const [details, setDetails] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const reportMutation = useMutation({
    mutationFn: async () =>
      api.post('/reports', {
        target_type: targetType,
        target_id: targetId,
        community_id: communityId ?? null,
        reason,
        details,
      }),
    onSuccess: () => {
      setSubmitted(true);
      setTimeout(() => {
        setSubmitted(false);
        setDetails('');
        onClose();
      }, 1200);
    },
  });

  return (
    <Modal open={open} onClose={onClose} title="Report content">
      {submitted ? (
        <p className="py-4 text-sm font-bold text-ink">
          Thank you. Our moderators will review this report shortly.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="space-y-2">
            {REASONS.map((r) => (
              <label
                key={r}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-edge bg-wash px-3.5 py-2.5 text-sm font-medium text-ink"
              >
                <input
                  type="radio"
                  name="report-reason"
                  checked={reason === r}
                  onChange={() => setReason(r)}
                />
                <span>{r}</span>
              </label>
            ))}
          </div>
          <Textarea
            rows={3}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Additional details (optional)"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={reportMutation.isPending}
              onClick={() => reportMutation.mutate()}
            >
              Submit report
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
