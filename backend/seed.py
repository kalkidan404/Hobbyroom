import os
import sys
from datetime import date, timedelta
from app import create_app
from app.extensions import db
from app.models import (
    Category,
    Challenge,
    ChallengeParticipant,
    Comment,
    Community,
    CommunityMember,
    CommunityModerator,
    Conversation,
    ConversationMember,
    Follow,
    Hobby,
    HobbyRecord,
    HobbySpace,
    LearningGoal,
    LearningJourney,
    LearningNote,
    Message,
    Milestone,
    Notification,
    Post,
    PostMedia,
    Project,
    Reaction,
    RecordMedia,
    Resource,
    User,
    UserHobby,
    UserProfile,
)


def seed_database(force: bool = False):
    flask_env = os.getenv("FLASK_ENV", "development").lower()
    allow_demo = os.getenv("ALLOW_DEMO_SEED", "false").lower() == "true"
    if flask_env == "production" and not (allow_demo or force):
        print("Refusing to seed demo data in production (set ALLOW_DEMO_SEED=true to override).")
        return

    if User.query.filter_by(email="maya@hobbyroom.app").first():
        print("Demo seed data already present; skipping without modifying existing users.")
        return

    # 1. Categories (11 predefined categories)
    categories_data = [
        ("Arts & Crafts", "arts-crafts", "Painting, pottery, textiles, and tactile making.", "palette", 1),
        ("Photography", "photography", "Capturing light, portraits, streets, and film.", "camera", 2),
        ("Music", "music", "Instruments, songwriting, theory, and practice.", "music", 3),
        ("Literature", "literature", "Reading circles, journaling, poetry, and fiction.", "book-open", 4),
        ("Nature & Gardening", "nature-gardening", "Urban balconies, houseplants, and botanical sketching.", "sprout", 5),
        ("Cooking", "cooking", "Sourdough, weeknight experiments, and pastry craft.", "utensils", 6),
        ("Technology", "technology", "Creative coding, electronics, and tinkering.", "cpu", 7),
        ("Sports & Fitness", "sports-fitness", "Running, climbing, yoga, and outdoor movement.", "activity", 8),
        ("Games & Strategy", "games-strategy", "Chess, tabletop RPGs, and puzzle craft.", "puzzle", 9),
        ("Fashion & Design", "fashion-design", "Sewing, pattern-making, and visible mending.", "scissors", 10),
        ("Languages & Culture", "languages-culture", "Language exchange, calligraphy, and cultural study.", "globe", 11),
    ]
    cats = {}
    for name, slug, desc, icon, order in categories_data:
        c = Category(name=name, slug=slug, description=desc, icon=icon, sort_order=order)
        db.session.add(c)
        cats[slug] = c
    db.session.flush()

    # 2. Hobbies
    hobbies_data = [
        ("arts-crafts", "Watercolor", "watercolor", "Fluid washes, botanical studies, and travel sketchbooks.", "https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=800&q=80"),
        ("arts-crafts", "Pottery", "pottery", "Wheel throwing, handbuilding, and glaze chemistry.", "https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?w=800&q=80"),
        ("arts-crafts", "Knitting", "knitting", "Cozy textures, colorwork, and mindful stitches.", "https://images.unsplash.com/photo-1584992236310-6edddc08acff?w=800&q=80"),
        ("photography", "Film Photography", "film-photography", "35mm rolls, darkroom prints, and analog patience.", "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=800&q=80"),
        ("music", "Piano", "piano", "Scales, voicings, and learning pieces measure by measure.", "https://images.unsplash.com/photo-1520523839897-bd0b52f945a0?w=800&q=80"),
        ("literature", "Creative Writing", "creative-writing", "Short stories, daily pages, and gentle critique.", "https://images.unsplash.com/photo-1455390582262-044cdead277a?w=800&q=80"),
        ("nature-gardening", "Gardening", "gardening", "Balcony herbs, soil health, and seasonal blooms.", "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=800&q=80"),
        ("cooking", "Home Cooking", "home-cooking", "Sourdough starters, fermented sauces, and slow Sundays.", "https://images.unsplash.com/photo-1556910103-1c02745aae4d?w=800&q=80"),
        ("technology", "Creative Coding", "creative-coding", "Generative art, shaders, and playful micro-tools.", "https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=800&q=80"),
        ("sports-fitness", "Bouldering", "bouldering", "Movement puzzles, footwork, and climbing logs.", "https://images.unsplash.com/photo-1522163182402-834f871fd851?w=800&q=80"),
        ("games-strategy", "Chess", "chess", "Endgame studies, openings, and friendly correspondence.", "https://images.unsplash.com/photo-1529699211952-734e80c4d42b?w=800&q=80"),
        ("fashion-design", "Visible Mending", "visible-mending", "Sashiko stitching, darning, and repairing beloved garments.", "https://images.unsplash.com/photo-1558769132-cb1aea458c5e?w=800&q=80"),
        ("languages-culture", "Japanese", "japanese", "Kana, kanji notebooks, and daily immersion.", "https://images.unsplash.com/photo-1528164344705-47542687000d?w=800&q=80"),
    ]
    hobbies = {}
    for cat_slug, name, slug, desc, cover in hobbies_data:
        h = Hobby(category_id=cats[cat_slug].id, name=name, slug=slug, description=desc, cover_url=cover)
        db.session.add(h)
        hobbies[slug] = h
    db.session.flush()

    # 3. Users
    def make_user(email, username, full_name, role, bio, location, avatar, cover):
        u = User(email=email, username=username, role=role, onboarding_completed=True)
        u.set_password("Hobbyroom123!")
        db.session.add(u)
        db.session.flush()
        db.session.add(
            UserProfile(
                user_id=u.id,
                full_name=full_name,
                bio=bio,
                location=location,
                avatar_url=avatar,
                cover_url=cover,
            )
        )
        return u

    maya = make_user(
        "maya@hobbyroom.app",
        "mayamakes",
        "Maya Chen",
        "user",
        "Slow Sundays, paint-stained fingers, and too many sketchbooks.",
        "Portland, OR",
        "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&q=80",
        "https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=1200&q=80",
    )
    julian = make_user(
        "julian@hobbyroom.app",
        "julianfilm",
        "Julian Brooks",
        "moderator",
        "Shooting 35mm on morning walks and learning to throw stoneware.",
        "Seattle, WA",
        "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&q=80",
        "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=1200&q=80",
    )
    elena = make_user(
        "elena@hobbyroom.app",
        "elenablooms",
        "Elena Rostova",
        "user",
        "Balcony herb gardener, sourdough baker, and weekend pianist.",
        "Austin, TX",
        "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=300&q=80",
        "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=1200&q=80",
    )
    admin = make_user(
        "admin@hobbyroom.app",
        "hobbyadmin",
        "Clara Vance",
        "admin",
        "Community steward keeping Hobbyroom warm, safe, and curious.",
        "Chicago, IL",
        "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=300&q=80",
        "https://images.unsplash.com/photo-1455390582262-044cdead277a?w=1200&q=80",
    )
    db.session.flush()

    # User hobbies
    for u, h_list in [
        (maya, ["watercolor", "film-photography", "gardening"]),
        (julian, ["film-photography", "pottery"]),
        (elena, ["gardening", "home-cooking", "piano"]),
        (admin, ["creative-writing", "watercolor"]),
    ]:
        for h_slug in h_list:
            db.session.add(UserHobby(user_id=u.id, hobby_id=hobbies[h_slug].id))

    # 4. Communities (decoupled from hobbies)
    comm_data = [
        ("watercolor", "Watercolor", "watercolor", "A gentle studio for wet-on-wet washes, plein air studies, and sketchbook habits.", True),
        ("film-photography", "Analog & 35mm", "analog-35mm", "Share contact sheets, meter readings, and favorite film stocks.", True),
        ("gardening", "Balcony & Herb Gardens", "balcony-herb-gardens", "Growing food and flowers in small sunny corners.", True),
        ("piano", "Adult Piano Learners", "adult-piano-learners", "No-pressure practice logs, fingerings, and first-song milestones.", False),
        ("home-cooking", "Slow Kitchen", "slow-kitchen", "Weekend fermentation, sourdough hydration notes, and cozy recipes.", False),
        ("pottery", "Wheel & Kiln", "wheel-and-kiln", "Centering clay, trimming foot rings, and glaze tests.", False),
    ]
    comms = {}
    for h_slug, name, slug, desc, featured in comm_data:
        c = Community(
            hobby_id=hobbies[h_slug].id,
            name=name,
            slug=slug,
            description=desc,
            cover_url=hobbies[h_slug].cover_url,
            rules="Be kind, credit references, and celebrate works-in-progress.",
            is_featured=featured,
            created_by=admin.id,
        )
        db.session.add(c)
        comms[slug] = c
    db.session.flush()

    for c_slug in ["watercolor", "analog-35mm", "balcony-herb-gardens"]:
        db.session.add(CommunityMember(community_id=comms[c_slug].id, user_id=maya.id))
    for c_slug in ["analog-35mm", "wheel-and-kiln"]:
        db.session.add(CommunityMember(community_id=comms[c_slug].id, user_id=julian.id))
    for c_slug in ["balcony-herb-gardens", "slow-kitchen", "adult-piano-learners"]:
        db.session.add(CommunityMember(community_id=comms[c_slug].id, user_id=elena.id))
    db.session.add(CommunityModerator(community_id=comms["analog-35mm"].id, user_id=julian.id))

    # Follows
    db.session.add(Follow(follower_id=maya.id, following_id=julian.id))
    db.session.add(Follow(follower_id=maya.id, following_id=elena.id))
    db.session.add(Follow(follower_id=julian.id, following_id=maya.id))

    # 5. Posts
    p1 = Post(
        author_id=maya.id,
        hobby_id=hobbies["watercolor"].id,
        community_id=comms["watercolor"].id,
        body="Third week practicing loose botanical washes without overworking the shadows. Letting the paper dry between layers finally clicked today.",
        post_type="progress",
        visibility="public",
        tags=["watercolor", "sketchbook", "botanical"],
    )
    p2 = Post(
        author_id=julian.id,
        hobby_id=hobbies["film-photography"].id,
        community_id=comms["analog-35mm"].id,
        body="Got my first home-developed roll of Ilford HP5 back from the drying cabinet. A few dust spots, but the contrast on the morning alley shots feels worth every minute.",
        post_type="post",
        visibility="public",
        tags=["35mm", "ilford", "analog"],
    )
    p3 = Post(
        author_id=elena.id,
        hobby_id=hobbies["gardening"].id,
        community_id=comms["balcony-herb-gardens"].id,
        title="How do you overwinter rosemary on a windy balcony?",
        body="My rosemary survived the first frost, but the northeast gusts are drying out the tips. Would burlap wrapping or moving it into a bright hallway work better?",
        post_type="discussion",
        visibility="public",
        tags=["herbs", "balcony"],
    )
    db.session.add_all([p1, p2, p3])
    db.session.flush()

    db.session.add(
        PostMedia(
            post_id=p1.id,
            media_type="image",
            url="https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=1000&q=80",
            mime_type="image/jpeg",
            file_size=240000,
        )
    )
    db.session.add(
        PostMedia(
            post_id=p2.id,
            media_type="image",
            url="https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=1000&q=80",
            mime_type="image/jpeg",
            file_size=210000,
        )
    )

    db.session.add(Reaction(post_id=p1.id, user_id=julian.id))
    db.session.add(Reaction(post_id=p1.id, user_id=elena.id))
    db.session.add(Comment(post_id=p1.id, author_id=elena.id, body="The restraint on those leaf edges looks so natural!"))

    # 6. Learning Journeys
    j1 = LearningJourney(
        user_id=maya.id,
        hobby_id=hobbies["watercolor"].id,
        title="Botanical Sketchbook Foundations",
        description="Building confidence with color mixing, wet-on-wet leaves, and negative space over 8 weeks.",
        status="active",
        visibility="public",
        start_date=date.today() - timedelta(days=21),
        target_date=date.today() + timedelta(days=35),
    )
    j2 = LearningJourney(
        user_id=elena.id,
        hobby_id=hobbies["piano"].id,
        title="Learning Piano from Scratch",
        description="Daily 20-minute sessions focusing on rhythm, chords, and playing a complete piece.",
        status="active",
        visibility="public",
        start_date=date.today() - timedelta(days=14),
        target_date=date.today() + timedelta(days=45),
    )
    db.session.add_all([j1, j2])
    db.session.flush()

    db.session.add(LearningGoal(journey_id=j1.id, title="Fill a 32-page pocket sketchbook", sort_order=0))
    for idx, (m_title, done) in enumerate([
        ("Build a 6-pigment mixing chart", True),
        ("Practice 10-minute wet-on-wet leaf studies", True),
        ("Paint a two-layer eucalyptus branch", False),
        ("Complete a full-spread garden study", False),
    ]):
        db.session.add(Milestone(journey_id=j1.id, title=m_title, is_completed=done, sort_order=idx))
    db.session.add(LearningNote(journey_id=j1.id, content="Using a #6 round sable brush holds just enough water for small petals."))

    for idx, (m_title, done) in enumerate([
        ("Understand piano keys & posture", True),
        ("Learn basic notes & treble clef", True),
        ("Practice simple melodies", True),
        ("Learn major & minor triads", False),
        ("Play a complete song smoothly", False),
    ]):
        db.session.add(Milestone(journey_id=j2.id, title=m_title, is_completed=done, sort_order=idx))

    # 7. Challenges
    ch1 = Challenge(
        hobby_id=hobbies["watercolor"].id,
        community_id=comms["watercolor"].id,
        created_by=admin.id,
        title="7 Days of Sketching",
        slug="7-days-of-sketching",
        description="Spend 15 quiet minutes each day sketching something from life — a mug, a leaf, or a corner of your desk.",
        cover_url="https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=900&q=80",
        how_it_works=[
            "Pick one small subject near you each day.",
            "Set a 15-minute timer and focus on observation over perfection.",
            "Share a photo of your page in the challenge thread.",
        ],
        start_date=date.today() - timedelta(days=2),
        end_date=date.today() + timedelta(days=12),
        is_featured=True,
    )
    ch2 = Challenge(
        hobby_id=hobbies["film-photography"].id,
        community_id=comms["analog-35mm"].id,
        created_by=julian.id,
        title="One Roll, One Focal Length",
        slug="one-roll-one-focal-length",
        description="Shoot an entire 36-exposure roll using only one prime lens to sharpen your framing.",
        cover_url="https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=900&q=80",
        how_it_works=[
            "Pick a 35mm or 50mm lens and leave the others at home.",
            "Finish the roll within two weeks.",
            "Post your favorite 3 frames with lighting notes.",
        ],
        start_date=date.today() + timedelta(days=3),
        end_date=date.today() + timedelta(days=21),
        is_featured=True,
    )
    db.session.add_all([ch1, ch2])
    db.session.flush()
    db.session.add(ChallengeParticipant(challenge_id=ch1.id, user_id=maya.id))

    # 8. Resources
    db.session.add_all([
        Resource(
            author_id=maya.id,
            hobby_id=hobbies["watercolor"].id,
            community_id=comms["watercolor"].id,
            title="Understanding Water-to-Pigment Ratios",
            description="A clear visual breakdown of tea, milk, cream, and butter consistencies for predictable washes.",
            resource_type="guide",
            external_url="https://handprint.com/HP/WCL/water.html",
        ),
        Resource(
            author_id=julian.id,
            hobby_id=hobbies["film-photography"].id,
            community_id=comms["analog-35mm"].id,
            title="Sunny 16 Rule Field Card",
            description="Printable quick-reference guide for metering daylight without batteries.",
            resource_type="article",
            external_url="https://www.ilfordphoto.com/sunny-16-rule/",
        ),
        Resource(
            author_id=elena.id,
            hobby_id=hobbies["piano"].id,
            community_id=comms["adult-piano-learners"].id,
            title="Open Studio Chord Voicing Basics",
            description="Beginner-friendly video tutorial on smooth voice leading between I-IV-V chords.",
            resource_type="video",
            external_url="https://www.openstudiojazz.com/",
        ),
    ])

    # 9. Conversation & Notification
    conv = Conversation()
    db.session.add(conv)
    db.session.flush()
    db.session.add(ConversationMember(conversation_id=conv.id, user_id=maya.id))
    db.session.add(ConversationMember(conversation_id=conv.id, user_id=julian.id))
    db.session.add(
        Message(
            conversation_id=conv.id,
            sender_id=julian.id,
            body="Hey Maya! Loved your botanical wash study — which paper weight are you using?",
        )
    )
    db.session.add(
        Notification(
            recipient_id=maya.id,
            actor_id=elena.id,
            notification_type="comment",
            entity_type="post",
            entity_id=p1.id,
            summary="Elena Rostova commented on your post.",
        )
    )

    # 10. Personal Hobby Spaces, Projects & Records (demonstrating custom hobbies + multi-level privacy)
    s1 = HobbySpace(
        user_id=maya.id,
        name="Watercolour Painting",
        slug="watercolour-painting",
        description="Loose botanical washes, colour mixing notes, and Sunday sketchbook pages.",
        cover_url="https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=900&q=80",
        icon="palette",
        started_at=date.today() - timedelta(days=90),
        visibility="public",
        tags=["botanical", "sketchbook", "wet-on-wet"],
    )
    s2 = HobbySpace(
        user_id=maya.id,
        name="Building Mechanical Keyboards",
        slug="building-mechanical-keyboards",
        description="Private notes on switch lubing, stabilizer tuning, and custom keycap layouts.",
        cover_url="https://images.unsplash.com/photo-1595225476474-87563907a212?w=900&q=80",
        icon="cpu",
        started_at=date.today() - timedelta(days=30),
        visibility="private",
        tags=["tactile", "solder", "65-percent"],
    )
    s3 = HobbySpace(
        user_id=julian.id,
        name="Analog 35mm Photography",
        slug="analog-35mm-photography",
        description="Contact sheets, sunny-16 exposure logs, and darkroom experiments.",
        cover_url="https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=900&q=80",
        icon="camera",
        started_at=date.today() - timedelta(days=120),
        visibility="public",
        tags=["35mm", "ilford", "street"],
    )
    db.session.add_all([s1, s2, s3])
    db.session.flush()

    proj1 = Project(
        hobby_space_id=s1.id,
        user_id=maya.id,
        title="Autumn Pocket Sketchbook",
        description="Filling a 32-page cotton sketchbook with leaves, mugs, and park corners.",
        status="active",
        visibility="public",
    )
    proj2 = Project(
        hobby_space_id=s2.id,
        user_id=maya.id,
        title="First 65% Custom Build",
        description="Lubing tactile switches and testing foam dampening.",
        status="active",
        visibility="private",
    )
    db.session.add_all([proj1, proj2])
    db.session.flush()

    r1 = HobbyRecord(
        hobby_space_id=s1.id,
        project_id=proj1.id,
        user_id=maya.id,
        title="Eucalyptus wet-on-wet leaf study",
        notes="Used sap green mixed with a touch of burnt sienna. Letting the first wash settle before dropping in darker pigment kept the edges soft.",
        record_type="practice",
        activity_date=date.today() - timedelta(days=2),
        visibility="public",
    )
    r2 = HobbyRecord(
        hobby_space_id=s1.id,
        project_id=proj1.id,
        user_id=maya.id,
        title="Private colour-mixing mistakes",
        notes="Overworked the sky wash on page 14 — need to use a larger mop brush and stop touching it once it starts drying.",
        record_type="reflection",
        activity_date=date.today() - timedelta(days=1),
        visibility="private",
    )
    r3 = HobbyRecord(
        hobby_space_id=s2.id,
        project_id=proj2.id,
        user_id=maya.id,
        title="Krytox 205g0 switch lubing session",
        notes="Lubed 70 tactile switches in two evenings. Avoiding the tactile legs preserved the crisp bump.",
        record_type="experiment",
        activity_date=date.today(),
        visibility="private",
    )
    r4 = HobbyRecord(
        hobby_space_id=s3.id,
        user_id=julian.id,
        title="Morning alley shadows on HP5 400",
        notes="Metered for the highlights at f/5.6, 1/250s. Loving the grain structure in the brick wall.",
        record_type="creation",
        activity_date=date.today() - timedelta(days=3),
        visibility="public",
    )
    db.session.add_all([r1, r2, r3, r4])
    db.session.flush()

    db.session.add(
        RecordMedia(
            record_id=r1.id,
            media_type="image",
            url="https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=1000&q=80",
            mime_type="image/jpeg",
            file_size=240000,
        )
    )
    db.session.add(
        RecordMedia(
            record_id=r4.id,
            media_type="image",
            url="https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=1000&q=80",
            mime_type="image/jpeg",
            file_size=210000,
        )
    )

    db.session.commit()
    print("Seeded Hobbyroom database successfully.")


if __name__ == "__main__":
    force_flag = "--force" in sys.argv
    app = create_app()
    with app.app_context():
        seed_database(force=force_flag)
