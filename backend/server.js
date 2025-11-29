const express = require('express');
const Razorpay = require('razorpay');
const bodyParser = require('body-parser');
const nodemailer = require('nodemailer');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const cors = require('cors');
const path = require('path');

const app = express();
const razorpay = new Razorpay({
  key_id: '',
  key_secret: '',
});

app.use(bodyParser.json());
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));


const dir = './receipts';
if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir);
}

app.post('/create_order', (req, res) => {
    const { fullName, fatherName, semester, course, rollNo, collegeRollNo, amount, email } = req.body;
    
    razorpay.orders.create({
        amount: amount * 100, 
        currency: "INR",
        receipt: "receipt#123",
        notes: {
            fullName,
            fatherName,
            semester,
            course,
            rollNo,
            collegeRollNo,
            email
        }
    })
    .then(order => {
        res.json({
            order_id: order.id,
            amount: order.amount
        });
    })
    .catch(err => {
        console.error('Error creating order:', err);
        res.status(500).json({ error: 'Error creating order: ' + err });
    });
});

app.post('/payment_success', (req, res) => {
    const { order_id, payment_id, signature, email, fullName, fatherName, semester, course, rollNo, collegeRollNo, amount } = req.body;

    // Verify the payment signature
    const hmac = require('crypto').createHmac('sha256', '0MH03VW6Rbn1I7kcJZLUW8Do');
    hmac.update(order_id + "|" + payment_id);
    const generatedSignature = hmac.digest('hex');

    if (generatedSignature === signature) {
        // Payment successful, send receipt email with PDF
        const doc = new PDFDocument();
        const filePath = `./receipts/fee_receipt_${payment_id}.pdf`;
        doc.pipe(fs.createWriteStream(filePath));

        doc.fontSize(16).text(`Fee Receipt`, { align: 'center' })
           .fontSize(12).text(`Full Name: ${fullName}`)
           .text(`Father's Name: ${fatherName}`)
           .text(`Semester: ${semester}`)
           .text(`Course: ${course}`)
           .text(`Roll Number: ${rollNo}`)
           .text(`College Roll Number: ${collegeRollNo}`)
           .text(`Payment Amount: ₹${amount}`)
           .text(`Payment ID: ${payment_id}`)
           .text(`Order ID: ${order_id}`);

        doc.end();

        // Send the email with the PDF attachment
        const transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: '', // Your Gmail email
                pass: '' // Your Gmail password or app password
            }
        });

        const mailOptions = {
            from: '', // Sender email
            to: email, 
            subject: 'Fee Payment Receipt',
            text: `Dear ${fullName},\n\nYour fee payment has been successfully processed. Attached is your fee receipt.`,
            attachments: [{
                filename: `fee_receipt_${payment_id}.pdf`,
                path: filePath
            }]
        };

        transporter.sendMail(mailOptions, (error, info) => {
            if (error) {
                console.error('Error sending email:', error);
                return res.status(500).json({ error: 'Error sending email: ' + error });
            }
            res.json({ success: true });
        });
    } else {
        res.status(400).json({ error: 'Payment verification failed' });
    }
});

app.listen(3000, () => {
    console.log('Server started on http://localhost:3000');
});