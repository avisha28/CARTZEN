from django import forms
from django.contrib.auth.forms import UserCreationForm
from django.contrib.auth.models import User
from django.core.validators import RegexValidator
from .models import CustomerAddress, Product, ProductReview

class RegisterForm(UserCreationForm):
    email = forms.EmailField()
    first_name = forms.CharField(max_length=80)
    phone = forms.CharField(max_length=20, required=False)
    class Meta:
        model = User
        fields = ('first_name','username','email','phone','password1','password2')
    def clean_email(self):
        email=self.cleaned_data['email'].lower()
        if User.objects.filter(email__iexact=email).exists(): raise forms.ValidationError('An account with this email already exists.')
        return email

class AddressForm(forms.ModelForm):
    phone = forms.CharField(validators=[RegexValidator(r'^\+?[0-9]{10,13}$', 'Enter a valid mobile number (10–13 digits).')])
    pincode = forms.CharField(validators=[RegexValidator(r'^[1-9][0-9]{5}$', 'Enter a valid 6-digit PIN code.')])
    class Meta:
        model=CustomerAddress
        fields=['full_name','phone','house','street','landmark','city','state','pincode','address_type','is_default']

    def save(self, commit=True):
        address=super().save(commit=False)
        if commit:
            if address.is_default:
                CustomerAddress.objects.filter(customer=address.customer).exclude(pk=address.pk).update(is_default=False)
            address.save()
        return address

class ProductForm(forms.ModelForm):
    class Meta:
        model=Product
        fields=['category','name','brand','description','price','discount_percent','stock','image_url','image','rating','is_active','is_featured']

class ReviewForm(forms.ModelForm):
    class Meta:
        model=ProductReview
        fields=['rating','title','body']
        widgets={'rating':forms.RadioSelect(choices=[(n,'★'*n) for n in range(1,6)])}
