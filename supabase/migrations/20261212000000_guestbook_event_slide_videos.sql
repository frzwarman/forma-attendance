-- Info acara: the opening popup's slides may be MP4 or WebM videos, uploaded to the guestbook-event bucket
-- next to the JPEG stills made from them. Until this is applied, picture slides upload and a video is
-- refused by Storage with a message about its type.
-- Rollback: update storage.buckets set allowed_mime_types = array['image/jpeg', 'application/pdf'] where id = 'guestbook-event';
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'application/pdf', 'video/mp4', 'video/webm']
where id = 'guestbook-event';
