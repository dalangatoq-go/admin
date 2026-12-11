-- Applied to Supabase project wkldfxdehvqkxoyvwuzp
-- Allows authenticated, database-authorized admins to remove feed media
-- during moderation. Does not grant public/anonymous access.
create policy "feed_media_delete_admin"
on storage.objects
for delete
to authenticated
using (bucket_id = 'feed-media' and coalesce(private.is_admin(), false));
