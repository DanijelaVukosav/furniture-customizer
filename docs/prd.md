# Product Requirements Specification (PRD)
## Custom Printed Fabric Furniture – Online Design & Ordering Platform

### 1. Project Overview

The goal of this project is to develop a publicly accessible web application that allows customers to create personalized furniture products using their own images or artwork.

Customers should be able to upload an image, select a furniture product, customize its appearance, and preview the final product in an interactive 3D environment. Once they are satisfied with the design, they should be able to submit an order and provide the necessary delivery information.

The initial product offering will focus on custom-printed cushions in different shapes and sizes. The platform should be designed in a modular and scalable way, allowing additional furniture products, such as armchairs, ottomans, and other upholstered furniture, to be introduced in the future.

The application will consist of two main areas:

- A public customer-facing application.
- A secure administrative dashboard for managing products, designs, and orders.

The entire customer-facing application must be available in Serbian, using Serbian Latin or Cyrillic according to the selected language configuration. The initial target audience is the Serbian-speaking market.

---

### 2. Main Objectives

The application should:

- Allow customers to create personalized furniture products using their own images.
- Provide an intuitive and visually appealing product customization experience.
- Display a realistic 3D preview of the selected furniture product.
- Allow customers to select product shapes, dimensions, and other available options.
- Enable customers to submit orders directly through the application.
- Provide administrators with a centralized interface for managing orders.
- Store uploaded images and customer designs securely.
- Support future expansion to additional furniture categories and product options.

---

### 3. User Roles

#### 3.1. Customer

A customer is a public user who accesses the application through a web browser.

Customers should be able to:

- Browse available furniture products.
- Select a product shape and size.
- Upload an image or artwork.
- Adjust the image placement on the product.
- Preview the customized product in 3D.
- Save or continue with their design.
- Proceed to a separate checkout process.
- Enter delivery and contact information.
- Submit an order.
- Receive confirmation that their order has been successfully submitted.

Customers should be able to use the application without creating an account in the initial version.

#### 3.2. Administrator

An administrator is an authorized internal user who manages the application and customer orders.

Administrators should be able to:

- Access a secure admin dashboard.
- View all submitted orders.
- Open individual order details.
- Review customer-uploaded images and product designs.
- View order specifications, including product type, shape, dimensions, and quantity.
- View customer and delivery information.
- Update order statuses.
- Search, filter, and sort orders.
- Manage available products and their configuration options.
- Access the final design preview and production-related files.

---

### 4. Customer-Facing Application

The customer-facing application must be publicly accessible through the internet and optimized for both desktop and mobile devices.

The interface should be modern, intuitive, and visually focused on the product customization experience.

The application must be available in Serbian.

#### 4.1. Product Selection

Customers should be able to browse and select available furniture products.

For the initial release, the product category will be:

**Custom Printed Cushions**

Each cushion product should support configurable options, including:

- Shape (square, rectangular, round, or other supported shapes).
- Dimensions (multiple available sizes).
- Product image or 3D model.
- Available customization options.
- Product price, if applicable.

The product catalog should be structured in a way that allows new product categories and product variations to be added without major changes to the application architecture.

#### 4.2. Image Upload

Customers must be able to upload their own images or artwork to be printed on the fabric.

The upload functionality should support common image formats, such as:

- JPG / JPEG
- PNG
- WebP

The application should validate uploaded files based on:

- Supported file format.
- Maximum file size.
- Minimum image resolution.
- Image dimensions and aspect ratio.

After uploading, the image should be stored securely and associated with the customer's current design session.

The application should provide a clear warning if the uploaded image does not have sufficient resolution for the selected product size.

#### 4.3. Image Customization

After uploading an image, customers should be able to customize how the image appears on the selected product.

The customization interface should support:

- Positioning the image on the product.
- Scaling the image.
- Moving the image horizontally and vertically.
- Adjusting the image crop.
- Resetting the image placement.
- Replacing the uploaded image.

The application should preserve the original uploaded image and store the customization settings separately.

This is important because the final production artwork may need to be generated using the original image and the saved transformation parameters.

---

### 5. 3D Product Preview and Configurator

A key feature of the application is an interactive 3D product preview.

Customers should be able to see how their uploaded image will look when printed on the fabric and applied to the selected furniture product.

The preview should be as realistic and visually appealing as possible.

#### 5.1. 3D Product Models

Each supported furniture product should have a dedicated 3D model.

For the initial release, 3D models should be created for the available cushion shapes and sizes.

The models should represent the physical appearance of the final product, including:

- Product shape.
- Fabric surface.
- Cushion volume and thickness.
- Seams and edges, where applicable.
- Fabric texture and material appearance.

The 3D models should be optimized for web performance and should load efficiently on desktop and mobile devices.

#### 5.2. Applying the Uploaded Image as a Texture

The uploaded image should be applied dynamically to the surface of the selected 3D product.

The application should use a texture-mapping approach to ensure that the image follows the shape and geometry of the furniture model.

The image should be mapped to the fabric surface using appropriate UV coordinates or another suitable texture-mapping technique.

The implementation should ensure that:

- The image follows the shape of the product.
- The image does not appear stretched or distorted.
- The image placement matches the customer's customization settings.
- The texture is displayed consistently across different product sizes.
- The image can be updated in real time when the customer changes the design.

The 3D preview should provide a realistic representation of the printed fabric, rather than simply displaying a flat image on top of the product.

#### 5.3. Interactive Preview

Customers should be able to interact with the 3D model.

The preview should support:

- Rotating the product.
- Viewing the product from different angles.
- Zooming in and out.
- Viewing the front, back, and sides where applicable.
- Updating the preview when the selected product or uploaded image changes.

The preview should remain responsive and provide a smooth user experience.

#### 5.4. Technical Approach

The development team should evaluate suitable technologies for implementing the 3D configurator.

Possible technologies include:

- Three.js.
- React Three Fiber.
- WebGL-based rendering.
- Other suitable browser-based 3D rendering technologies.

The final implementation should prioritize visual quality, performance, maintainability, and ease of adding new product models.

The 3D product preview should be treated as a reusable component that can support multiple furniture categories in the future.

---

### 6. Design Configuration and Persistence

Each customer design should be represented as a configurable product instance.

The application should store the following information for each design:

- Selected product.
- Product shape.
- Product dimensions.
- Uploaded image reference.
- Image positioning and scaling settings.
- Texture or material configuration.
- Selected customization options.
- Generated preview image, if applicable.

The design configuration should be saved before the customer proceeds to checkout.

This will allow the checkout process to use the exact product configuration created in the customization step.

---

### 7. Checkout and Order Submission

The checkout process should be implemented as a separate step from the product customization experience.

Customers should first complete their design and then proceed to checkout.

The checkout flow should include the following steps:

1. Review the customized product.
2. Confirm the selected product and dimensions.
3. Enter customer contact information.
4. Enter delivery information.
5. Review the order summary.
6. Submit the order.

The checkout form should collect the necessary information, including:

- Customer full name.
- Phone number.
- Email address, if required.
- Delivery address.
- City or municipality.
- Postal code.
- Additional delivery instructions, if applicable.

The order should include a reference to the customer's final design configuration and uploaded image.

After successful submission, the customer should see an order confirmation page.

The application should also provide an order confirmation message containing the order reference number and a summary of the submitted order.

Payment processing can be implemented as a separate phase, depending on the business requirements.

---

### 8. Admin Dashboard

The application must include a secure administrative dashboard that is accessible only to authorized users.

The dashboard should provide a centralized overview of all submitted orders.

#### 8.1. Order Management

Administrators should be able to:

- View all orders.
- Search orders by order number or customer information.
- Filter orders by status.
- Sort orders by date.
- Open individual order details.
- Review the customer's uploaded image.
- View the customized product preview.
- View product specifications.
- View customer and delivery information.
- Update the order status.

#### 8.2. Order Details

Each order detail page should display:

- Order ID.
- Order creation date.
- Customer information.
- Delivery information.
- Product name.
- Product shape and dimensions.
- Quantity.
- Uploaded image.
- Final product preview.
- Saved design configuration.
- Order status.
- Internal notes, if supported.

The administrator should be able to access the original uploaded image and the final production-ready artwork, where available.

#### 8.3. Order Statuses

The initial order management system should support the following statuses:

- New
- Confirmed
- In Production
- Ready for Shipment
- Shipped
- Completed
- Cancelled

The order status should be editable by administrators.

The system should store the date and time of each status change.

#### 8.4. Product Management

The admin dashboard should provide basic product management functionality.

Administrators should be able to:

- Create and edit products.
- Enable or disable products.
- Configure available product shapes.
- Configure available dimensions.
- Update product information.
- Manage product prices, if pricing is included.
- Associate products with their corresponding 3D models.

The product management structure should support future product categories without requiring a complete redesign of the admin interface.

---

### 9. Data Storage and Backend Requirements

The application should use a backend system to manage:

- Customer orders.
- Product catalog.
- Product configurations.
- Uploaded images.
- Design configurations.
- Order statuses.
- Administrative users.

Uploaded images should be stored in a suitable file storage solution rather than directly in the database.

The database should store references to the uploaded files and the associated design configuration.

The system should ensure that each order is connected to the exact design created by the customer.

The backend should expose the necessary API endpoints for the customer-facing application and the admin dashboard.

---

### 10. Security and Privacy

The application must implement appropriate security measures.

Requirements include:

- Secure administrator authentication.
- Authorization checks for administrative functionality.
- Validation of uploaded files.
- Protection against unauthorized access to customer orders.
- Secure storage of uploaded images.
- Input validation for all customer forms.
- Protection against common web application vulnerabilities.
- Compliance with applicable data protection requirements.

Customers should not be able to access other customers' orders or uploaded images through predictable URLs or identifiers.

---

### 11. Performance and User Experience

The application should provide a smooth and responsive experience.

Performance requirements include:

- Fast initial page loading.
- Optimized 3D models and textures.
- Efficient image processing.
- Responsive design for mobile and desktop.
- Clear loading indicators during image upload and 3D model initialization.
- Graceful handling of errors.
- Appropriate fallback behavior if 3D rendering is not supported by the user's device or browser.

The 3D configurator should be optimized to avoid excessive memory usage, particularly when customers upload high-resolution images.

---

### 12. Scalability and Future Enhancements

The application should be designed to support future development.

Potential future features include:

- Additional furniture categories, such as armchairs, ottomans, and upholstered furniture.
- Additional fabric and material options.
- Multiple uploaded images or patterns.
- Advanced image editing tools.
- Customer accounts and order history.
- Online payment integration.
- Automated order confirmation emails.
- Production-ready print file generation.
- Additional languages.
- More advanced product customization options.

The initial architecture should avoid hardcoding functionality specifically for cushions wherever a reusable product configuration model can be implemented.

---

### 13. Initial MVP Scope

The first version of the application should focus on delivering the core customer experience and order management functionality.

The MVP should include:

**Customer Application**
- Publicly accessible web application.
- Serbian-language interface.
- Cushion product catalog.
- Multiple cushion shapes and dimensions.
- Image upload.
- Basic image positioning and scaling.
- Interactive 3D product preview.
- Design configuration persistence.
- Separate checkout flow.
- Customer and delivery information form.
- Order submission.
- Order confirmation page.

**Admin Dashboard**
- Secure administrator login.
- Order overview.
- Order details.
- Uploaded image and product preview.
- Order status management.
- Basic product and dimension management.

**Technical Foundation**
- Backend API.
- Database for products, designs, and orders.
- Secure image storage.
- Reusable 3D configurator architecture.
- Responsive frontend.

---

### 14. Definition of Done

The MVP will be considered complete when:

- Customers can access the application publicly.
- The customer interface is available in Serbian.
- Customers can select a cushion product, shape, and size.
- Customers can upload an image.
- The uploaded image can be positioned and scaled.
- The image is applied to the 3D product model as a fabric texture.
- Customers can interact with the 3D preview.
- The selected design configuration is saved.
- Customers can complete the checkout process.
- Orders are successfully stored in the backend.
- Administrators can view and manage submitted orders.
- Administrators can access the uploaded image and final product preview.
- The application works reliably on supported desktop and mobile browsers.
- The architecture allows additional furniture products to be introduced in the future.


