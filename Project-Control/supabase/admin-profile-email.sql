-- Run once after adding the email column to profiles.
-- This assigns the existing Auth user shown in the dashboard to the Admin profile.
update public.profiles
set email = 'sorawitarm771@gmail.com',
    username = 'Admin',
    display_name = 'Administrator',
    role = 'admin',
    active = true
where id = '78ca4f94-68e7-4e8b-9197-202b5a868380';
