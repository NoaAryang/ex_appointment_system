1. Timezone Conflicts: How would you handle timezone conflicts between participants in an appointment?
   Save appointment start_utc and end_utc in UTC
   Save preferred_timezone (Asia/Jakarta, Pacific/Auckland) each users
   Display time in viewer’s timezone

2. Database Optimization: How can you optimize database queries to efficiently fetch user-specific appointments?
   Indexing appointment_participants(user_id), appointments(start_utc, end_utc)
   Add Pagination (LIMIT/OFFSET) for large datasets
   Select only columns needed

3. Additional Features: If this application were to become a real product, what additional features would you implement? Why?
   add Prevent double-booking by checking if participants already have meetings overlapping the proposed time
   add Email/push notifications for reminders
   Sync with Google Calendar / Outlook

4. Session Management: How would you manage user sessions securely while keeping them lightweight (e.g., avoiding large JWT payloads)?
   Avoid stuffing user data into JWT payloads, fetch user profile from DB when needed (by id users)
   Use a strong SESSION_SECRET
   Destroy session on logout
