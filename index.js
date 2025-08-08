const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');

// Load environment variables
dotenv.config();
const app = express();
const port = process.env.PORT || 5000;
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
// Middleware
app.use(cors());
app.use(express.json());
var admin = require("firebase-admin");

var serviceAccount = require("./blood-donation-a12-4846b-firebase-admin.json");

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

// custom middlewares
const verifyFBToken = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
        return res.status(401).send({ message: 'unauthorized access' })
    }
    const token = authHeader.split(' ')[1];
    if (!token) {
        return res.status(401).send({ message: 'unauthorized access' })
    }

    // verify the token
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        req.decoded = decoded;
        next();
    }
    catch (error) {
        return res.status(403).send({ message: 'forbidden access' })
    }
}



const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@riyad-mongodb.jhclqno.mongodb.net/?retryWrites=true&w=majority&appName=Riyad-MongoDB`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});



async function run() {
    try {
        // Connect the client to the server	(optional starting in v4.7)
        // await client.connect();

        const db = client.db('blood_donationDB');
        const usersCollection = db.collection('users');
        const districtsCollection = db.collection('districts');
        const upazilasCollection = db.collection('upazilas');
        const donationsCollection = db.collection('donations');
        const blogsCollection = db.collection('blogs');
        const paymentsInfoCollection = db.collection('payments');




        // Districts
        app.get('/districts', async (req, res) => {
            const result = await districtsCollection.find().toArray();
            res.send(result);
        })
        // Upazilas
        app.get('/upazilas', async (req, res) => {
            const result = await upazilasCollection.find().toArray();
            res.send(result);
        })

        app.post('/users', async (req, res) => {
            const email = req.body.email;
            const userExists = await usersCollection.findOne({ email })
            if (userExists) {
                // update last log in
                return res.status(200).send({ message: 'User already exists', inserted: false });
            }
            const user = req.body;
            const result = await usersCollection.insertOne(user);
            res.send(result);
        })

        // GET user profile by userEmail
        app.get('/user', async (req, res) => {
            const email = req.query.email;
            const user = await usersCollection.findOne({ email: email });
            res.json(user);
        });

        // Same thing get user profile by email change the api
        app.get('/usersMatchByEmail', async (req, res) => {
            const email = req.query.email;
            const user = await usersCollection.findOne({ email: email });
            res.send(user);
        });

        // Get Total Users
        app.get('/users', verifyFBToken, async (req, res) => {
            const result = await usersCollection.find().toArray();
            res.send(result);
        })

        // Update user profile by userEmail
        app.put('/user', async (req, res) => {
            const email = req.query.email;
            const updatedData = req.body;

            // Example update query
            const result = await usersCollection.updateOne(
                { email: email },
                { $set: updatedData }
            );
            res.send(result);
        });

        // PATCH: Update user role
        app.patch('/users/:id', async (req, res) => {
            const id = req.params;
            const role = req.body;

            const userId = new ObjectId(id)
            console.log(userId, role)

            const result = await usersCollection.updateOne({ _id: userId }, { $set: role })
            res.send(result)
        });

        // PATCH: Update user status
        app.patch('/users/:id', async (req, res) => {
            const id = req.params;
            const status = req.body;
            const userId = new ObjectId(id)
            const result = await usersCollection.updateOne({ _id: userId }, { $set: status })
            res.send(result)
        });

        // Create Donation Requests
        app.post('/donation-requests', async (req, res) => {
            const user = req.body;
            const result = await donationsCollection.insertOne(user)
            res.send(result)
        })

        // Get all donations data
        app.get('/all-donations', verifyFBToken, async (req, res) => {
            const result = await donationsCollection.find().toArray();
            res.send(result);
        })

        // Get donations data by email
        app.get('/donations', verifyFBToken, async (req, res) => {
            const email = req.query.email;
            const result = await donationsCollection.find({ requesterEmail: email }).toArray();
            res.json(result);
        })

        // Getting donation data by id
        app.get('/donations/:id', verifyFBToken, async (req, res) => {
            const id = req.params;
            const query = { _id: new ObjectId(id) }
            const result = await donationsCollection.find(query).toArray();
            res.json(result);
        })
        // update the donation status
        app.patch("/donation/:id", async (req, res) => {
            const id = req.params;
            const status = req.body;
            try {
                const result = await donationsCollection.updateOne(
                    { _id: new ObjectId(id) },
                    { $set: status }
                );
                res.send(result);
            } catch (err) {
                console.error(err);
                res.status(500).send({ message: "Failed to update status" });
            }
        });

        // DELETE /donation-delete/:id
        app.delete('/donation-delete/:id', async (req, res) => {
            const id = req.params.id;

            if (!ObjectId.isValid(id)) {
                return res.status(400).json({ error: 'Invalid donation ID' });
            }

            try {
                const result = await donationsCollection.deleteOne({ _id: new ObjectId(id) });

                if (result.deletedCount === 1) {
                    res.json({ deletedCount: 1 });
                } else {
                    res.status(404).json({ error: 'Donation not found' });
                }
            } catch (error) {
                console.error('Delete donation error:', error);
                res.status(500).json({ error: 'Server error' });
            }
        });

        // Blog post
        app.post('/blogs', async (req, res) => {
            const blog = req.body;
            const result = await blogsCollection.insertOne(blog);
            res.send(result);
        });


        // Blogs get
        app.get('/blogs', verifyFBToken, async (req, res) => {
            try {
                const blogs = await blogsCollection.find().sort({ createdAt: -1 }).toArray();
                res.json(blogs);
            } catch (err) {
                console.error(err);
                res.status(500).json({ error: 'Failed to fetch blogs' });
            }
        });

        // Blogs get id data
        app.get('/blogs/:id', async (req, res) => {
            const { id } = req.params;
            const blog = await blogsCollection.findOne({ _id: new ObjectId(id) });
            res.send(blog);
        });

        // Update blogs
        app.patch('/blogs/:id', async (req, res) => {
            const { id } = req.params;
            const updatedBlog = req.body;

            const result = await blogsCollection.updateOne(
                { _id: new ObjectId(id) },
                { $set: updatedBlog }
            );

            res.send(result);
        });


        // server/routes/blogs.js or similar
        app.get('/blogsPublished', async (req, res) => {
            try {
                const data = req.body;

                console.log(data)
                const blogs = await blogsCollection
                    .find({ status: 'published' })
                    .sort({ createdAt: -1 }) // newest first
                    .toArray();
                res.json(blogs);
            } catch (error) {
                res.status(500).json({ message: 'Failed to fetch published blogs' });
            }
        });



        app.patch("/blogs/publish/:id", async (req, res) => {
            const id = req.params.id;
            console.log(id)
            try {
                const result = await blogsCollection.updateOne(
                    { _id: new ObjectId(id) },
                    { $set: { status: "published" } }
                );
                res.send(result);
            } catch (error) {
                res.status(500).send({ error: "Failed to publish blog" });
            }
        });

        app.patch("/blogs/unpublish/:id", async (req, res) => {
            const id = req.params.id;
            try {
                const result = await blogsCollection.updateOne(
                    { _id: new ObjectId(id) },
                    { $set: { status: "draft" } }
                );
                res.send(result);
            } catch (error) {
                res.status(500).send({ error: "Failed to unpublish blog" });
            }
        });
        // data update in bold
        app.delete("/blogs/:id", async (req, res) => {
            const id = req.params.id;
            try {
                const result = await blogsCollection.deleteOne({ _id: new ObjectId(id) });
                res.send(result);
            } catch (error) {
                res.status(500).send({ error: "Failed to delete blog" });
            }
        });
        app.get("/search-donors", async (req, res) => {
            const { bloodGroup, districtName, upazila } = req.query;

            const query = {
                role: "donor",
                status: "active", // Optional: only show active users
                bloodGroup: bloodGroup,
                district: districtName, // this should match the `id` in district collection
                upazila: upazila
            };

            const donors = await usersCollection.find(query).toArray();
            res.send(donors);
        });

        // for my donation request pagination 
        app.get("/paginated-donation-reqByPending", async (req, res) => {
            const startIndex = parseInt(req.query.startIndex);
            const endIndex = parseInt(req.query.endIndex);
            if (isNaN(startIndex) || isNaN(endIndex) || startIndex < 0 || endIndex <= startIndex) {
                return res.status(400).json({ message: "Invalid startIndex or endIndex" });
            }
            const limit = endIndex - startIndex;
            const paginatedData = await donationsCollection.find({ status: 'pending' }).skip(startIndex).limit(limit).toArray();
            const total = await donationsCollection.countDocuments({ status: 'pending' });
            res.send({
                data: paginatedData,
                total,
                startIndex,
                endIndex,
                hasMore: endIndex < total
            });
        });
        app.get("/donation-request-details/:id", verifyFBToken, async (req, res) => {
            const donationId = req.params.id;
            const objectId = new ObjectId(donationId);
            const donation = await donationsCollection.findOne({ _id: objectId });
            if (!donation) {
                return res.status(404).send({ message: "Donation request not found" });
            }
            res.send(donation);
        });
        app.put('/update-forDonation-status/:DR_id', verifyFBToken, async (req, res) => {
            const id = req.params.DR_id;
            const query = { _id: new ObjectId(id) };
            const donorData = req.body;
            const options = { upsert: true }
            const updated = await donationsCollection.updateOne(query, { $set: { ...donorData, status: 'inprogress' } }, options)
            res.send(updated)
        })
        // Stripe Payment API
        app.post('/create-payment-intent', async (req, res) => {
            try {
                const { amount } = req.body;

                if (!amount || isNaN(amount)) {
                    return res.status(400).json({ error: "Amount is required and must be a number." });
                }
                const paymentIntent = await stripe.paymentIntents.create({
                    amount: amount * 100, // amount in cents (e.g. $10 = 1000)
                    currency: 'usd',
                    payment_method_types: ['card'],
                });

                res.status(200).send({
                    clientSecret: paymentIntent.client_secret
                });
            } catch (error) {
                console.error("Stripe Error:", error.message);
                res.status(500).json({ error: error.message });
            }
        });
        app.post('/paymant-success-data', verifyFBToken, async (req, res) => {
            const paynentInfo = req.body
            const payment = await paymentsInfoCollection.insertOne(paynentInfo)
            res.send(payment)
        })
        app.get("/paginated-all-FundsByEmail", verifyFBToken, async (req, res) => {
            const email = req.decoded.email
            const startIndex = parseInt(req.query.startIndex);
            const endIndex = parseInt(req.query.endIndex);
            if (isNaN(startIndex) || isNaN(endIndex) || startIndex < 0 || endIndex <= startIndex) {
                return res.status(400).json({ message: "Invalid startIndex or endIndex" });
            }
            const limit = endIndex - startIndex;
            const paginatedData = await paymentsInfoCollection.find({ userEmail: email }).skip(startIndex).limit(limit).toArray();
            const total = await paymentsInfoCollection.countDocuments({ userEmail: email });
            res.send({
                data: paginatedData,
                total,
                startIndex,
                endIndex,
                hasMore: endIndex < total
            });
        });
        app.get("/get-user-role", verifyFBToken, async (req, res) => {
            const user = await usersCollection.findOne({ email: req.decoded.email });
            res.send({ role: user.role, status: user.status });
        });
        app.get("/paginated-donation-requests", verifyFBToken, async (req, res) => {
            const startIndex = parseInt(req.query.startIndex);
            const endIndex = parseInt(req.query.endIndex);
            if (isNaN(startIndex) || isNaN(endIndex) || startIndex < 0 || endIndex <= startIndex) {
                return res.status(400).json({ message: "Invalid startIndex or endIndex" });
            }
            const limit = endIndex - startIndex;
            const paginatedData = await donationsCollection.find().skip(startIndex).limit(limit).toArray();
            const total = await donationsCollection.countDocuments();
            res.send({
                data: paginatedData,
                total,
                startIndex,
                endIndex,
                hasMore: endIndex < total
            });
        });


        // Send a ping to confirm a successful connection
        await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment. You successfully connected to MongoDB!");
    } finally {

    }
}
run().catch(console.dir);


// Default route
app.get('/', (req, res) => {
    res.send('Blood Donation Server is Running!');
});

// Start server
app.listen(port, () => {
    console.log(`Server is listening on port ${port}`);
});